const labels = {owner:'Владелец',editor:'Редактор',viewer:'Наблюдатель'};
export async function accountRequest(path, data) {
  const response = await fetch('/api/' + path, data ? {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
  } : undefined);
  const result = await response.json();
  if (response.status === 401) location.replace('/login.html');
  if (!response.ok) throw new Error(result.error);
  return result;
}
function make(tag, text) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
}
function control(form, name, text, tag, type, value) {
  const label = make('label',text);
  const input = make(tag);
  input.name = name;
  if (type) input.type = type;
  if (type === 'checkbox') input.checked = value;
  else if (tag !== 'select') input.value = value || '';
  label.append(input);
  form.append(label);
  return input;
}
function button(form, text) { form.append(make('button',text)); }
function submit(form, status, handler) {
  form.onsubmit = async event => {
    event.preventDefault();
    const submitter = event.submitter || form.querySelector('button');
    submitter.disabled = true;
    try { await handler(); status.textContent = 'Сохранено.'; }
    catch (error) { status.textContent = error.message; }
    finally { submitter.disabled = false; }
  };
}
export async function mountAccount(user) {
  const panel = document.querySelector('#account');
  document.querySelector('#identity').textContent = user.username + ' · ' + labels[user.role];
  document.querySelector('#logout').onclick = async () => {
    try { await accountRequest('logout',{}); location.replace('/login.html'); }
    catch (error) { document.querySelector('#status').textContent = error.message; }
  };
  const message = make('p');
  message.setAttribute('role','status');
  const passwordForm = make('form');
  for (const [name,label,hint] of [['current','Текущий пароль','current-password'],['password','Новый пароль','new-password']]) {
    const input = control(passwordForm,name,label,'input','password');
    input.autocomplete = hint;
    input.minLength = 14;
    input.maxLength = 160;
    input.required = true;
  }
  button(passwordForm,'Сменить пароль');
  submit(passwordForm,message,async()=>{
    await accountRequest('password',Object.fromEntries(new FormData(passwordForm)));
    location.replace('/login.html');
  });
  const password = make('details');
  password.dataset.accountView = 'settings';
  password.append(make('summary','Сменить пароль'),passwordForm);
  panel.append(password,message);
  if (user.role !== 'owner') return;
  const details = make('details');
  details.dataset.accountView = 'users';
  const content = make('div');
  details.append(make('summary','Пользователи и права доступа'),content);
  panel.append(details);
  async function refresh() {
    const data = await accountRequest('users');
    content.replaceChildren(make('h3','Уровни доступа'));
    for (const role of data.roles) {
      const form = make('form');
      form.className = 'account-form';
      form.append(make('strong',labels[role.name]));
      const edit = control(form,'edit','Редактирование и предпросмотр','input','checkbox',role.edit);
      const publish = control(form,'publish','Публикация на сайте','input','checkbox',role.publish);
      edit.onchange = () => { if (!edit.checked) publish.checked = false; };
      publish.onchange = () => { if (publish.checked) edit.checked = true; };
      button(form,'Сохранить права');
      submit(form,message,()=>accountRequest('roles',{role:role.name,edit:edit.checked,publish:publish.checked}));
      content.append(form);
    }
    content.append(make('h3','Пользователи'));
    function userForm(existing) {
      const form = make('form');
      form.className = 'account-form';
      const username = control(form,'username','Логин','input','text',existing?.username);
      username.required = true;
      username.maxLength = 40;
      username.readOnly = !!existing;
      const role = control(form,'role','Роль','select');
      for (const name of ['editor','viewer']) {
        const option = make('option',labels[name]);
        option.value = name;
        role.append(option);
      }
      role.value = existing?.role || 'editor';
      const active = control(form,'enabled','Доступ разрешён','input','checkbox',existing?.enabled ?? true);
      const password = control(form,'password',existing ? 'Новый пароль (по желанию)' : 'Пароль','input','password');
      password.required = !existing;
      password.autocomplete = 'new-password';
      password.minLength = 14;
      password.maxLength = 160;
      button(form,existing?'Сохранить пользователя':'Создать пользователя');
      submit(form,message,async()=>{
        await accountRequest('users',{username:username.value,role:role.value,enabled:active.checked,
          password:password.value,create:!existing});
        await refresh();
      });
      return form;
    }
    for (const account of data.users) if (account.role !== 'owner') content.append(userForm(account));
    content.append(make('h3','Новый пользователь'),userForm());
  }
  await refresh();
}
