<?php
// Arquivo onde os dados serão salvos
$arquivoDados = 'dados_graficos.json';
$tempoLimpeza = 7 * 24 * 60 * 60; // 7 dias em segundos

// Função para ler os dados
function lerDados($arquivo) {
    if (!file_exists($arquivo)) {
        // Se não existe, cria estrutura inicial com a data de hoje
        return ['inicio' => time(), 'servidores' => []];
    }
    return json_decode(file_get_contents($arquivo), true) ?? ['inicio' => time(), 'servidores' => []];
}

// === AÇÃO: SALVAR DADOS (Chamado a cada atualização do painel) ===
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['acao']) && $_POST['acao'] === 'salvar') {
    $novosDados = json_decode($_POST['dados'], true); // Recebe array do JS
    
    if ($novosDados) {
        $db = lerDados($arquivoDados);
        $agora = time();

        // 1. VERIFICAÇÃO DE 7 DIAS (LIMPEZA AUTOMÁTICA)
        if (($agora - $db['inicio']) > $tempoLimpeza) {
            // Passou 7 dias! Faz backup (opcional) e reseta
            $backupName = 'backup_graficos_' . date('Y-m-d_H-i-s') . '.json';
            file_put_contents($backupName, json_encode($db)); // Salva backup antes de limpar
            
            // Reseta o banco
            $db = ['inicio' => $agora, 'servidores' => []];
        }

        // 2. ATUALIZA OS DADOS
        foreach ($novosDados as $servidor) {
            $nome = $servidor['servidor'];
            $ping = floatval($servidor['ping']);
            
            if (!isset($db['servidores'][$nome])) {
                $db['servidores'][$nome] = [];
            }

            // Adiciona novo ponto: [Timestamp, Ping]
            // Nota: Para economizar espaço, salvamos apenas hora e valor
            $db['servidores'][$nome][] = [$agora, $ping];
        }

        // Salva no arquivo
        file_put_contents($arquivoDados, json_encode($db));
        echo "salvo";
    }
}

// === AÇÃO: LER HISTÓRICO (Chamado ao abrir o gráfico) ===
if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['servidor'])) {
    $nome = $_GET['servidor'];
    $db = lerDados($arquivoDados);

    if (isset($db['servidores'][$nome])) {
        // Retorna o histórico desse servidor
        header('Content-Type: application/json');
        echo json_encode($db['servidores'][$nome]);
    } else {
        echo json_encode([]);
    }
}
?>