<?php
$arquivoServidores = 'servidores.json';
$arquivoManutencao = 'manutencao.json';
$arquivoTelegram   = 'telegram.json';

function lerJson($caminho) { return file_exists($caminho) ? json_decode(file_get_contents($caminho), true) : []; }
function salvarJson($caminho, $dados) { file_put_contents($caminho, json_encode($dados, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)); }

$acao = $_POST['acao'] ?? $_GET['acao'] ?? '';

if ($acao === 'adicionar') {
    $nome = trim($_POST['nome']);
    $ip   = trim($_POST['ip']);
    $cat  = trim($_POST['categoria']) ?: 'Geral';
    $icon = trim($_POST['icone']) ?: 'server';
    $agent = trim($_POST['agente']); // URL do agente

    if ($nome && $ip) {
        $servidores = lerJson($arquivoServidores);
        $servidores[$nome] = [
            'ip' => $ip,
            'categoria' => $cat,
            'icone' => $icon,
            'agente' => $agent
        ];
        salvarJson($arquivoServidores, $servidores);
        echo "ok";
    }
}

if ($acao === 'remover') {
    $nome = trim($_POST['nome']);
    $servidores = lerJson($arquivoServidores);
    if (isset($servidores[$nome])) {
        unset($servidores[$nome]);
        salvarJson($arquivoServidores, $servidores);
        echo "ok";
    }
}

if ($acao === 'listar') {
    header('Content-Type: application/json');
    $lista = lerJson($arquivoServidores);
    // Normaliza dados antigos
    $novaLista = [];
    foreach($lista as $n => $d) {
        if (is_string($d)) $novaLista[$n] = ['ip'=>$d, 'categoria'=>'Geral', 'icone'=>'server', 'agente'=>''];
        else $novaLista[$n] = $d;
    }
    echo json_encode($novaLista);
}

if ($acao === 'toggle_manutencao') {
    $nome = trim($_POST['nome']); $lista = lerJson($arquivoManutencao);
    if (in_array($nome, $lista)) { $lista = array_values(array_diff($lista, [$nome])); echo "ativo"; } 
    else { $lista[] = $nome; echo "manutencao"; }
    salvarJson($arquivoManutencao, $lista);
}
if ($acao === 'listar_manutencao') { header('Content-Type: application/json'); echo json_encode(lerJson($arquivoManutencao)); }
if ($acao === 'salvar_telegram') { $d=['token'=>$_POST['token'],'chat_id'=>$_POST['chat_id'],'ativo'=>$_POST['ativo']==='true']; salvarJson($arquivoTelegram, $d); echo "ok"; }
if ($acao === 'ler_telegram') { header('Content-Type: application/json'); echo json_encode(lerJson($arquivoTelegram)); }
?>