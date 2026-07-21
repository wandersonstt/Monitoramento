<?php
// Agente leve para coletar dados do servidor (Windows/Linux)
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *'); // Permite que seu painel acesse de outro IP

function getCpuUsage() {
    if (stristr(PHP_OS, 'win')) {
        $cmd = "wmic cpu get loadpercentage /value";
        exec($cmd, $output);
        foreach ($output as $line) {
            if (preg_match("/^LoadPercentage=(\d+)/", $line, $match)) return $match[1];
        }
        return 0;
    } else {
        $load = sys_getloadavg();
        return (float)$load[0] * 100; 
    }
}

function getMemoryUsage() {
    if (stristr(PHP_OS, 'win')) {
        $free = 0; $total = 0;
        exec('wmic os get FreePhysicalMemory,TotalVisibleMemorySize /value', $output);
        foreach ($output as $line) {
            if (preg_match("/^FreePhysicalMemory=(\d+)/", $line, $m)) $free = $m[1];
            if (preg_match("/^TotalVisibleMemorySize=(\d+)/", $line, $m)) $total = $m[1];
        }
        return ($total > 0) ? round((($total - $free) / $total) * 100, 1) : 0;
    } else {
        $free = shell_exec('free');
        $free = (string)trim($free);
        $arr = explode("\n", $free);
        $mem = array_filter(explode(" ", $arr[1]));
        $mem = array_merge($mem); // Reindexa
        return round(($mem[2] / $mem[1]) * 100, 1);
    }
}

function getDiskUsage() {
    $dt = disk_total_space(".");
    $df = disk_free_space(".");
    return round((($dt - $df) / $dt) * 100, 1);
}

echo json_encode([
    'cpu' => min(100, round(getCpuUsage(), 1)),
    'ram' => getMemoryUsage(),
    'disk' => getDiskUsage()
]);
?>