<?php
// Desativa a compressão de output para garantir que o resultado seja enviado imediatamente
if (ini_get('zlib.output_compression')) {
    ini_set('zlib.output_compression', 'Off');
}

// Desativa o limite de tempo (embora o exec/fsockopen deva falhar instantaneamente se bloqueado)
set_time_limit(0); 

$disabled_functions = array_map('trim', explode(',', ini_get('disable_functions')));
$critical_functions = ['exec', 'shell_exec', 'fsockopen', 'dns_get_record'];
$status = "✅ OK: Todas as funções críticas parecem estar HABILITADAS.\n\n";

$error = false;
foreach ($critical_functions as $func) {
    if (in_array($func, $disabled_functions) || !function_exists($func)) {
        $status = "⚠️ ERRO: Pelo menos uma função crítica está BLOQUEADA no seu servidor:\n";
        $error = true;
        break;
    }
}

if ($error) {
    foreach ($critical_functions as $func) {
        if (in_array($func, $disabled_functions) || !function_exists($func)) {
            $status .= "  - ❌ $func (Bloqueada)\n";
        } else {
            $status .= "  - ✅ $func (Habilitada)\n";
        }
    }
    $status .= "\nSolução: Contate sua hospedagem para liberar as funções marcadas com '❌'.";
} else {
    // Se estiverem habilitadas, tenta executar um comando rápido para confirmar
    $host = '127.0.0.1';
    $cmd = (strtoupper(substr(PHP_OS, 0, 3)) === 'WIN') ? "ping -n 1 -w 100 " . escapeshellarg($host) : "ping -c 1 -W 0.1 " . escapeshellarg($host);
    
    // shell_exec é usado para capturar a saída, se ele retornar NULL, a função está falhando.
    $output_exec = @shell_exec($cmd . ' 2>&1');
    
    if ($output_exec !== null && !empty($output_exec)) {
        $status .= "\n✅ Teste de execução (shell_exec) OK. Resultado do Ping 127.0.0.1:\n\n$output_exec";
    } elseif ($output_exec === null) {
        $status .= "\n⚠️ Teste de execução (shell_exec) falhou (retornou NULL). A função exec/shell_exec provavelmente está bloqueada ou sem permissão de shell.";
    } else {
        $status .= "\n✅ Teste de execução (shell_exec) OK. (Resultado vazio, o que é comum em hosts sem IP 127.0.0.1, mas a função funciona).";
    }
}

echo nl2br($status);
?>