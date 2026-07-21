<?php
$arquivo = 'historico.txt';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (file_exists($arquivo)) {
        echo file_get_contents($arquivo);
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $acao = $_POST['acao'] ?? '';

    if ($acao === 'salvar') {
        $tipo = $_POST['tipo'] ?? 'info';
        $time = $_POST['time'] ?? date('H:i:s');
        $msg  = $_POST['msg'] ?? '';
        $linha = "$tipo|$time|$msg" . PHP_EOL;
        file_put_contents($arquivo, $linha, FILE_APPEND);
    }

    if ($acao === 'limpar') {
        file_put_contents($arquivo, '');
    }
}
?>