<?php
header('Content-Type: application/json');
$url = $_GET['url'] ?? '';

if (!$url) { echo json_encode(['error' => 'Sem URL']); exit; }

$ch = curl_init();
curl_setopt($ch, CURLOPT_URL, $url);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_TIMEOUT, 2); // Timeout rápido (2s)
curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
$result = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($httpCode == 200 && $result) {
    echo $result;
} else {
    echo json_encode(['error' => 'Falha', 'cpu'=>0, 'ram'=>0, 'disk'=>0]);
}
?>