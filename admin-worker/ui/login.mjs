for (const form of document.forms) {
  form.onsubmit = async event => {
    event.preventDefault();
    const status = document.querySelector('#login-status');
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const response = await fetch('/api/' + form.id, {method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify(Object.fromEntries(new FormData(form)))});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      location.replace('/');
    } catch (error) {
      status.textContent = error.message || 'Не удалось войти.';
    } finally { button.disabled = false; }
  };
}
fetch('/api/setup-status').then(response=>response.json()).then(data=>{
  if (data.setup) document.querySelector('#setup').hidden = false;
}).catch(()=>{});
