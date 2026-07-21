<?php
$arquivo = 'notas.txt';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (file_exists($arquivo)) {
        echo file_get_contents($arquivo);
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (isset($_POST['texto'])) {
        file_put_contents($arquivo, $_POST['texto']);
    }
}
?>