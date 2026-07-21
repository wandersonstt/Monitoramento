<?php
// api_tools.php - Versão Final Revisada (v14)
// Garante resposta limpa e sem travamentos

// 1. Configurações de Silêncio e Tempo
ob_start(); // Segura qualquer saída
error_reporting(0);
ini_set('display_errors', 0);
set_time_limit(300); // 5 minutos
header('Content-Type: text/plain; charset=utf-8');
header('Access-Control-Allow-Origin: *');

$acao = $_POST['acao'] ?? '';
$host = $_POST['host'] ?? '';
$port = $_POST['port'] ?? 80;

// Sanitização
$host = str_replace(['http://', 'https://'], '', $host);
$host = explode('/', $host)[0];
$host = preg_replace('/[^a-zA-Z0-9.-]/', '', $host);

// --- FUNÇÕES DE SEGURANÇA ---

// Converte tudo para UTF-8 para não quebrar o JSON
function utf8ize($d) {
    if (is_array($d)) {
        foreach ($d as $k => $v) $d[$k] = utf8ize($v);
    } else if (is_string($d)) {
        return mb_convert_encoding($d, 'UTF-8', 'UTF-8, ISO-8859-1, Windows-1252');
    }
    return $d;
}

// Envia resposta marcada
function final_response($data) {
    ob_end_clean(); // Limpa lixo anterior
    echo "||JSON_START||";
    echo json_encode(utf8ize($data), JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
    echo "||JSON_END||";
    exit;
}

function run_cmd_safe($cmd) {
    if (!function_exists('exec')) return ['output' => "Função exec() bloqueada no servidor.", 'return' => -1];
    $output = []; $return = 0;
    $isWin = strtoupper(substr(PHP_OS, 0, 3)) === 'WIN';
    if ($isWin) $cmd = 'cmd /C "' . $cmd . '"';
    @exec($cmd . ' 2>&1', $output, $return);
    return ['output' => implode("\n", $output), 'return' => $return];
}

try {
    if ($acao === 'meu_ip') {
        final_response(['ip' => $_SERVER['REMOTE_ADDR'] ?? 'Desconhecido']);
    }

    if ($acao === 'ping') {
        if (!$host) final_response(['msg'=>'Host vazio','status'=>'error']);
        $cmd = (strtoupper(substr(PHP_OS, 0, 3)) === 'WIN') ? "ping -n 4 $host" : "ping -c 4 $host";
        $res = run_cmd_safe($cmd);
        final_response(['msg' => $res['output'] ?: "Sem resposta.", 'status' => 'ok']);
    }

    if ($acao === 'traceroute') {
        if (!$host) final_response(['msg'=>'Host vazio','status'=>'error']);
        $cmd = (strtoupper(substr(PHP_OS, 0, 3)) === 'WIN') ? "tracert -d -h 15 $host" : "traceroute -n -m 15 $host";
        $res = run_cmd_safe($cmd);
        final_response(['msg' => $res['output'] ?: "Concluído.", 'status' => 'ok']);
    }

    if ($acao === 'porta') {
        if (!function_exists('fsockopen')) final_response(['msg' => "fsockopen bloqueado.", 'status' => 'error']);
        $fp = @fsockopen($host, $port, $e, $s, 3);
        final_response(['msg'=> $fp ? "✅ Porta $port ABERTA." : "❌ Porta $port FECHADA.", 'status'=>$fp?'ok':'error']);
        if($fp) @fclose($fp);
    }

    if ($acao === 'whois') {
        $res = run_cmd_safe("whois ".escapeshellarg($host));
        $msg = $res['output'];
        if (empty($msg) || stripos($msg, 'error')!==false) {
            if(function_exists('fsockopen')) {
                $s = @fsockopen("whois.iana.org", 43, $e, $err, 5);
                if($s){ fputs($s, $host."\r\n"); $msg = stream_get_contents($s); @fclose($s); }
            }
        }
        final_response(['msg' => $msg ?: "Falha Whois.", 'status' => 'ok']);
    }

    if ($acao === 'dns') {
        $a = @dns_get_record($host, DNS_A); $mx = @dns_get_record($host, DNS_MX);
        $txt = "--- A ---\n"; if($a) foreach($a as $r) $txt.=$r['ip']."\n";
        $txt.= "\n--- MX ---\n"; if($mx) foreach($mx as $r) $txt.=$r['target']."\n";
        final_response(['msg' => $txt, 'status' => 'ok']);
    }

    if ($acao === 'http_header') {
        if(!function_exists('curl_init')) final_response(['msg' => "cURL ausente.", 'status' => 'error']);
        $ch = curl_init("http://$host");
        curl_setopt($ch, CURLOPT_HEADER, true);
        curl_setopt($ch, CURLOPT_NOBODY, true);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 10);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
        $h = curl_exec($ch); $i = curl_getinfo($ch); curl_close($ch);
        final_response(['msg' => $h ? "HTTP ".$i['http_code']."\n\n".$h : "Falha HTTP.", 'status' => $h?'ok':'error']);
    }

    if ($acao === 'reverse_dns') {
        $r = @dns_get_record($host, DNS_PTR);
        final_response(['msg' => $r ? $r[0]['target'] : "Sem PTR.", 'status' => 'ok']);
    }

    if ($acao === 'admin_scan') {
        if(!function_exists('curl_init')) final_response(['msg' => "cURL ausente.", 'status' => 'error']);
        $paths = ['admin', 'login', 'wp-admin', 'dashboard', 'panel', 'user', 'adm', 'sistema', 'backend', 'cpanel'];
        $found = [];
        foreach($paths as $path) {
            $ch = curl_init("http://$host/$path/");
            curl_setopt($ch, CURLOPT_NOBODY, true);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_TIMEOUT, 2);
            curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
            curl_exec($ch);
            $c = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if($c==200 || $c==403 || $c==302) $found[] = "[$c] /$path/";
        }
        final_response(['msg' => count($found)>0 ? implode("\n", $found) : "Nenhum painel encontrado.", 'status' => 'ok']);
    }

} catch (Exception $e) {
    final_response(['msg' => "Erro Interno: " . $e->getMessage(), 'status' => 'error']);
}

final_response(['msg' => "Ação desconhecida", 'status' => 'error']);
?>