<?php
header('Content-Type: application/json');

// Recebe a ação e dados
$acao = $_POST['acao'] ?? 'enviar';
$arquivoTelegram = 'telegram.json';

// --- FUNCIONALIDADE 1: OBTER CHAT ID AUTOMATICAMENTE ---
if ($acao === 'obter_id') {
    $token = $_POST['token'] ?? '';
    
    if (!$token) {
        echo json_encode(['success' => false, 'error' => 'Token não informado.']);
        exit;
    }

    // Consulta atualizações do Bot para ver quem falou com ele
    $url = "https://api.telegram.org/bot$token/getUpdates";
    
    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    $result = curl_exec($ch);
    curl_close($ch);

    $data = json_decode($result, true);

    if (isset($data['result']) && !empty($data['result'])) {
        // Pega a última interação
        $ultimo = end($data['result']);
        
        // Tenta encontrar o ID em diferentes tipos de mensagem (privada, grupo, canal)
        $chat_id = $ultimo['message']['chat']['id'] 
                ?? $ultimo['my_chat_member']['chat']['id'] 
                ?? $ultimo['channel_post']['chat']['id'] 
                ?? null;

        $nome = $ultimo['message']['chat']['first_name'] 
             ?? $ultimo['message']['chat']['title'] 
             ?? 'Usuário/Grupo';

        if ($chat_id) {
            echo json_encode(['success' => true, 'chat_id' => $chat_id, 'nome' => $nome]);
        } else {
            echo json_encode(['success' => false, 'error' => 'Não foi possível ler o ID da última mensagem.']);
        }
    } else {
        echo json_encode(['success' => false, 'error' => 'Nenhuma mensagem encontrada. Envie um "Oi" para seu Bot no Telegram e tente novamente.']);
    }
    exit;
}

// --- FUNCIONALIDADE 2: ENVIAR NOTIFICAÇÃO ---
if ($acao === 'enviar') {
    $msg = $_POST['msg'] ?? '';

    if (!file_exists($arquivoTelegram)) exit;
    $config = json_decode(file_get_contents($arquivoTelegram), true);

    // Só envia se estiver configurado e ativo
    if ($msg && isset($config['ativo']) && $config['ativo'] && $config['token'] && $config['chat_id']) {
        $token = $config['token'];
        $chat_id = $config['chat_id'];
        
        $url = "https://api.telegram.org/bot$token/sendMessage";
        $data = [
            'chat_id' => $chat_id,
            'text' => $msg,
            'parse_mode' => 'HTML'
        ];

        $ch = curl_init();
        curl_setopt($ch, CURLOPT_URL, $url);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $data);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
        $result = curl_exec($ch);
        curl_close($ch);
        
        echo $result;
    }
}
?>