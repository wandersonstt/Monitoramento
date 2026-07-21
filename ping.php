<?php
set_time_limit(60);
header('Content-Type: application/json');

$arquivoServidores = 'servidores.json';
$arquivoUptime = 'uptime.json';

$servidores = file_exists($arquivoServidores) ? json_decode(file_get_contents($arquivoServidores), true) : [];
$uptimeDB = file_exists($arquivoUptime) ? json_decode(file_get_contents($arquivoUptime), true) : [];

function pingICMP($host) {
    $isWindows = strtoupper(substr(PHP_OS, 0, 3)) === 'WIN';
    $cmd = $isWindows ? "ping -n 1 -w 1000 " . escapeshellarg($host) : "ping -c 1 -W 1 " . escapeshellarg($host);
    exec($cmd, $output, $result);
    if ($result === 0) {
        $str = implode(" ", $output);
        if (preg_match('/(?:time|tempo)[=<]\s*(\d+[\.,]?\d*)\s*ms/i', $str, $matches)) {
            return (float)str_replace(',', '.', $matches[1]);
        }
        return 1; 
    }
    return false;
}

function pingPorta($host, $port) {
    $starttime = microtime(true);
    $file = @fsockopen($host, $port, $errno, $errstr, 1); 
    $stoptime = microtime(true);
    if ($file) {
        fclose($file);
        return round(($stoptime - $starttime) * 1000, 2);
    }
    return false;
}

$response = [];
$dadosAlterados = false;

foreach ($servidores as $nome => $dados) {
    $ipFull = is_array($dados) ? $dados['ip'] : $dados;
    if (!$ipFull) continue;

    if (strpos($ipFull, ':') !== false) {
        $parts = explode(':', $ipFull);
        $time = pingPorta($parts[0], intval($parts[1]));
    } else {
        $time = pingICMP($ipFull);
    }

    $status = ($time !== false) ? 'online' : 'offline';
    
    if (!isset($uptimeDB[$nome])) $uptimeDB[$nome] = ['checks' => 0, 'ups' => 0];
    $uptimeDB[$nome]['checks']++;
    if ($status === 'online') $uptimeDB[$nome]['ups']++;
    
    $total = $uptimeDB[$nome]['checks'];
    $pct = ($total > 0) ? ($uptimeDB[$nome]['ups'] / $total) * 100 : 0;
    $dadosAlterados = true;

    $response[] = [
        'servidor' => $nome,
        'ip' => $ipFull,
        'status' => $status,
        'ping_avg' => ($time !== false) ? number_format($time, 0) . ' ms' : 'N/A',
        'ping_raw' => ($time !== false) ? $time : 9999,
        'uptime' => number_format($pct, 1) . '%'
    ];
}

if ($dadosAlterados) file_put_contents($arquivoUptime, json_encode($uptimeDB));
echo json_encode($response);
?>