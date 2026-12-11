<?php
declare(strict_types=1);
require dirname(__DIR__) . '/src/bootstrap.php';
session_start();
function order_json(array $data, int $status = 200): never {
    http_response_code($status); header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit;
}
if (empty($_SESSION['minishop_admin'])) order_json(['ok'=>false,'message'=>'نشست مدیریت معتبر نیست.'],401);
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    $orders = db()->query('SELECT * FROM orders ORDER BY id DESC')->fetchAll();
    foreach ($orders as &$order) {
        $order['items'] = json_decode((string)$order['items_json'], true) ?: [];
        unset($order['items_json']);
    }
    order_json(['ok'=>true,'orders'=>$orders]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'PATCH') {
    header('Allow: GET, PATCH'); order_json(['ok'=>false,'message'=>'روش درخواست پشتیبانی نمی‌شود.'],405);
}
$token = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
if (empty($_SESSION['minishop_csrf']) || !hash_equals($_SESSION['minishop_csrf'], $token)) order_json(['ok'=>false,'message'=>'درخواست معتبر نیست؛ صفحه را تازه‌سازی کن.'],419);
$data = json_decode(file_get_contents('php://input'), true) ?: [];
$id = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);
$status = trim((string)($data['status'] ?? ''));
$allowed = ['در انتظار بررسی','در حال پردازش','ارسال شده','تحویل شده','لغو شده'];
if (!$id || $id < 1 || !in_array($status,$allowed,true)) order_json(['ok'=>false,'message'=>'شناسه یا وضعیت سفارش معتبر نیست.'],422);
$stmt = db()->prepare('UPDATE orders SET status=? WHERE id=?'); $stmt->execute([$status,$id]);
if (!$stmt->rowCount()) {
    $check=db()->prepare('SELECT 1 FROM orders WHERE id=?'); $check->execute([$id]);
    if (!$check->fetchColumn()) order_json(['ok'=>false,'message'=>'سفارش پیدا نشد.'],404);
}
order_json(['ok'=>true,'message'=>'وضعیت سفارش به‌روزرسانی شد.']);
