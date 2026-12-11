<?php
declare(strict_types=1);
require dirname(__DIR__) . '/src/bootstrap.php';
session_start();

function admin_json(array $data, int $status = 200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function require_admin(): void {
    if (empty($_SESSION['minishop_admin'])) admin_json(['ok'=>false,'message'=>'نشست مدیریت معتبر نیست.'], 401);
}
function payload(): array {
    $data = json_decode(file_get_contents('php://input'), true);
    return is_array($data) ? $data : [];
}
function validate_csrf(): void {
    $token = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    if (empty($_SESSION['minishop_csrf']) || !hash_equals($_SESSION['minishop_csrf'], $token)) {
        admin_json(['ok'=>false,'message'=>'درخواست معتبر نیست؛ صفحه را تازه‌سازی کن.'], 419);
    }
}
function product_data(array $data): array {
    $name = trim((string)($data['name'] ?? ''));
    $category = trim((string)($data['category'] ?? ''));
    $price = filter_var($data['price'] ?? null, FILTER_VALIDATE_INT);
    $oldPriceRaw = trim((string)($data['old_price'] ?? ''));
    $oldPrice = $oldPriceRaw === '' ? null : filter_var($oldPriceRaw, FILTER_VALIDATE_INT);
    $rating = filter_var($data['rating'] ?? 4.8, FILTER_VALIDATE_FLOAT);
    $image = trim((string)($data['image'] ?? ''));
    $badge = trim((string)($data['badge'] ?? ''));
    $description = trim((string)($data['description'] ?? ''));
    if ($name === '' || mb_strlen($name) > 160) admin_json(['ok'=>false,'message'=>'نام محصول الزامی و حداکثر ۱۶۰ نویسه است.'],422);
    if ($category === '' || mb_strlen($category) > 80) admin_json(['ok'=>false,'message'=>'دسته‌بندی معتبر وارد کن.'],422);
    if ($price === false || $price < 0) admin_json(['ok'=>false,'message'=>'قیمت باید عدد صحیح و غیرمنفی باشد.'],422);
    if ($oldPriceRaw !== '' && ($oldPrice === false || $oldPrice < 0)) admin_json(['ok'=>false,'message'=>'قیمت قبلی معتبر نیست.'],422);
    if ($rating === false || $rating < 0 || $rating > 5) admin_json(['ok'=>false,'message'=>'امتیاز باید بین صفر تا پنج باشد.'],422);
    if ($image === '' || mb_strlen($image) > 1000 || !filter_var($image, FILTER_VALIDATE_URL) || !in_array(strtolower((string)parse_url($image, PHP_URL_SCHEME)), ['http','https'], true)) admin_json(['ok'=>false,'message'=>'آدرس تصویر باید یک URL معتبر HTTP یا HTTPS باشد.'],422);
    return [
        $name, $category, $price, $oldPrice, $rating, $badge, $image, $description,
        !empty($data['featured']) ? 1 : 0, !empty($data['is_active']) ? 1 : 0
    ];
}
require_admin();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET') {
    $rows = db()->query('SELECT * FROM products ORDER BY id DESC')->fetchAll();
    admin_json(['ok'=>true,'products'=>$rows]);
}
validate_csrf();
if ($method === 'POST') {
    $values = product_data(payload());
    $stmt = db()->prepare('INSERT INTO products (name,category,price,old_price,rating,badge,image,description,featured,is_active) VALUES (?,?,?,?,?,?,?,?,?,?)');
    $stmt->execute($values);
    admin_json(['ok'=>true,'id'=>(int)db()->lastInsertId(),'message'=>'محصول با موفقیت اضافه شد.'],201);
}
if ($method === 'PUT') {
    $data = payload();
    $id = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) admin_json(['ok'=>false,'message'=>'شناسه محصول معتبر نیست.'],422);
    $values = product_data($data);
    $values[] = $id;
    $stmt = db()->prepare('UPDATE products SET name=?,category=?,price=?,old_price=?,rating=?,badge=?,image=?,description=?,featured=?,is_active=? WHERE id=?');
    $stmt->execute($values);
    if (!$stmt->rowCount()) {
        $exists = db()->prepare('SELECT 1 FROM products WHERE id=?'); $exists->execute([$id]);
        if (!$exists->fetchColumn()) admin_json(['ok'=>false,'message'=>'محصول پیدا نشد.'],404);
    }
    admin_json(['ok'=>true,'message'=>'تغییرات محصول ذخیره شد.']);
}
if ($method === 'DELETE') {
    $data = payload();
    $id = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) admin_json(['ok'=>false,'message'=>'شناسه محصول معتبر نیست.'],422);
    $stmt = db()->prepare('DELETE FROM products WHERE id=?'); $stmt->execute([$id]);
    if (!$stmt->rowCount()) admin_json(['ok'=>false,'message'=>'محصول پیدا نشد.'],404);
    admin_json(['ok'=>true,'message'=>'محصول حذف شد.']);
}
header('Allow: GET, POST, PUT, DELETE');
admin_json(['ok'=>false,'message'=>'روش درخواست پشتیبانی نمی‌شود.'],405);
