<?php
/**
 * Plugin Name: SREDA Site Editor
 * Description: Редактор сайта SREDA с публикацией через GitHub Pages.
 * Version: 1.0.0
 * Requires at least: 6.5
 * Requires PHP: 8.0
 */
defined('ABSPATH') || exit;
const SREDA_EDITOR_FILES = ['index.html', 'lending-pod-klyuch/index.html', 'sait-kompanii/index.html', 'internet-magazin/index.html'];

register_activation_hook(__FILE__, static function () {
    foreach (['administrator', 'editor'] as $name) {
        $role = get_role($name);
        if ($role) $role->add_cap('sreda_edit_content');
    }
});
add_action('admin_menu', static function () {
    add_menu_page('Редактор СРЕДА', 'Редактор СРЕДА', 'sreda_edit_content', 'sreda-site-editor', static function () {
        if (!current_user_can('sreda_edit_content')) wp_die('Доступ запрещён.');
        wp_enqueue_style('sreda-site-editor', plugins_url('ui/admin.css', __FILE__), [], '1.0.0');
        wp_enqueue_script_module('sreda-site-editor', plugins_url('ui/admin.mjs', __FILE__), [], '1.0.0');
        printf('<div class="wrap sreda-editor" id="sreda-settings" data-api="%s" data-nonce="%s">',
            esc_url(rest_url('sreda-editor/v1/')), esc_attr(wp_create_nonce('wp_rest')));
        readfile(__DIR__ . '/ui/editor.html');
        echo '</div>';
    }, 'dashicons-edit-page');
});
add_action('rest_api_init', static function () {
    foreach (['me' => 'sreda_editor_me', 'content' => 'sreda_editor_content'] as $path => $handler) {
        register_rest_route('sreda-editor/v1', '/' . $path, [
            'methods' => 'GET', 'callback' => $handler,
            'permission_callback' => static fn() => current_user_can('sreda_edit_content'),
        ]);
    }
    register_rest_route('sreda-editor/v1', '/publish', [
        'methods' => 'POST', 'callback' => 'sreda_editor_publish',
        'permission_callback' => static fn() => current_user_can('manage_options') && current_user_can('sreda_edit_content'),
    ]);
});
function sreda_editor_error(string $message, int $status) {
    return new WP_Error('sreda_editor_error', $message, ['status' => $status]);
}
function sreda_editor_me(): array {
    $allowed = current_user_can('manage_options');
    return ['username' => wp_get_current_user()->user_login, 'role' => $allowed ? 'administrator' : 'editor', 'edit' => true, 'publish' => $allowed];
}
function sreda_editor_github(string $path, string $method = 'GET', ?array $payload = null) {
    $token = defined('SREDA_EDITOR_GITHUB_TOKEN') ? trim(SREDA_EDITOR_GITHUB_TOKEN) : '';
    if (!preg_match('/\Agithub_pat_[A-Za-z0-9_]+\z/', $token)) return sreda_editor_error('Добавьте ключ публикации SREDA в конфигурацию WordPress.', 503);
    $options = ['method' => $method, 'timeout' => 15, 'redirection' => 0, 'headers' => [
        'Authorization' => 'Bearer ' . $token, 'Accept' => 'application/vnd.github+json',
        'User-Agent' => 'SREDA WordPress editor', 'X-GitHub-Api-Version' => '2022-11-28',
    ]];
    if ($payload !== null) {
        $options['headers']['Content-Type'] = 'application/json';
        $options['body'] = wp_json_encode($payload);
    }
    $r = wp_remote_request('https://api.github.com/repos/LenaSuper/sreda-web' . $path, $options);
    if (is_wp_error($r)) return sreda_editor_error('WordPress не смог соединиться с GitHub.', 502);
    $status = wp_remote_retrieve_response_code($r);
    if ($status < 200 || $status >= 300) {
        if ($method === 'PATCH' && in_array($status, [409, 422], true)) return sreda_editor_error('Главная ветка изменилась или защищена. Перезагрузите редактор.', 409);
        return sreda_editor_error('GitHub отклонил запрос (HTTP ' . $status . ').', 502);
    }
    $result = json_decode(wp_remote_retrieve_body($r), true);
    return is_array($result) ? $result : sreda_editor_error('GitHub вернул некорректный ответ.', 502);
}
function sreda_editor_head() {
    $ref = sreda_editor_github('/git/ref/heads/main');
    if (is_wp_error($ref)) return $ref;
    $head = $ref['object']['sha'] ?? '';
    return preg_match('/\A[a-f0-9]{40}\z/', $head) ? $head : sreda_editor_error('Версия сайта недоступна.', 502);
}
function sreda_editor_content() {
    $head = sreda_editor_head();
    if (is_wp_error($head)) return $head;
    $files = [];
    foreach (SREDA_EDITOR_FILES as $path) {
        $file = sreda_editor_github('/contents/' . $path . '?ref=' . $head);
        if (is_wp_error($file)) return $file;
        if (($file['encoding'] ?? '') !== 'base64' || !is_string($file['content'] ?? null)) return sreda_editor_error('Файл сайта недоступен.', 502);
        $files[$path] = $file['content'];
    }
    $response = new WP_REST_Response(['head' => $head, 'files' => $files]);
    $response->header('Cache-Control', 'private, no-store');
    return $response;
}
function sreda_editor_publish(WP_REST_Request $request) {
    $invalid = sreda_editor_error('Проверьте размер и формат изменений.', 400);
    if (strlen($request->get_body()) > 8 * 1024 * 1024) return $invalid;
    $data = $request->get_json_params();
    $head = $data['head'] ?? '';
    $files = $data['files'] ?? null;
    $uploads = $data['uploads'] ?? null;
    if (!is_string($head) || !preg_match('/\A[a-f0-9]{40}\z/', $head) ||
        !is_array($files) || !$files || count($files) > count(SREDA_EDITOR_FILES) ||
        !is_array($uploads) || count($uploads) > 12) return $invalid;
    $tree = [];
    foreach ($files as $item) {
        if (!is_array($item)) return $invalid;
        $path = $item['path'] ?? '';
        $content = $item['content'] ?? null;
        if (!in_array($path, SREDA_EDITOR_FILES, true) || isset($tree[$path]) ||
            !is_string($content) || strlen($content) > 1200000) return $invalid;
        $tree[$path] = ['path' => $path, 'mode' => '100644', 'type' => 'blob', 'content' => $content];
    }
    $images = [];
    foreach ($uploads as $item) {
        if (!is_array($item)) return $invalid;
        $path = $item['path'] ?? '';
        $image = $item['data'] ?? null;
        $prefix = 'data:image/jpeg;base64,';
        if (!is_string($path) || !preg_match('#\Aassets/portfolio/[a-f0-9-]{36}\.jpg\z#', $path) ||
            isset($images[$path]) || !is_string($image) || strlen($image) > 900000 ||
            !str_starts_with($image, $prefix)) return $invalid;
        $encoded = substr($image, strlen($prefix));
        $binary = base64_decode($encoded, true);
        if ($binary === false || !str_starts_with($binary, "\xFF\xD8\xFF")) return $invalid;
        $images[$path] = $encoded;
    }
    $current = sreda_editor_head();
    if (is_wp_error($current)) return $current;
    if ($current !== $head) return sreda_editor_error('Сайт уже изменился. Скопируйте правки и перезагрузите редактор.', 409);
    $base = sreda_editor_github('/git/commits/' . $head);
    if (is_wp_error($base)) return $base;
    foreach ($images as $path => $encoded) {
        $blob = sreda_editor_github('/git/blobs', 'POST', ['content' => $encoded, 'encoding' => 'base64']);
        if (is_wp_error($blob)) return $blob;
        $tree[$path] = ['path' => $path, 'sha' => $blob['sha'], 'mode' => '100644', 'type' => 'blob'];
    }
    $next = sreda_editor_github('/git/trees', 'POST', ['base_tree' => $base['tree']['sha'], 'tree' => array_values($tree)]);
    if (is_wp_error($next)) return $next;
    $commit = sreda_editor_github('/git/commits', 'POST', ['message' => 'Обновление сайта из редактора СРЕДА в WordPress', 'tree' => $next['sha'], 'parents' => [$head]]);
    if (is_wp_error($commit)) return $commit;
    $result = sreda_editor_github('/git/refs/heads/main', 'PATCH', ['sha' => $commit['sha'], 'force' => false]);
    return is_wp_error($result) ? $result : ['ok' => true, 'commit' => $commit['sha']];
}
