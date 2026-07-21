// ferramentas.js v20 - QR Code Transparente
$(document).ready(function() {
    toggleQrInputs(); 
    getDeviceInfo();
    $('.click-copy').click(function(){ navigator.clipboard.writeText($(this).text()); alert('Copiado!'); });
    $('#pass-len').on('input', function(){ $('#pass-val').text(this.value); });
    $(document).keydown(function(e) { if(e.key === "Escape") closeAllModals(); });
});

// MODAIS
window.openModal = function(id) { $('#modal-overlay').addClass('active'); $('#' + id).addClass('active'); };
window.closeAllModals = function() { $('.modal-window').removeClass('active'); $('#modal-overlay').removeClass('active'); };

// PARSER
function parseResponse(raw) {
    try {
        const s="||JSON_START||", e="||JSON_END||";
        const i1=raw.indexOf(s), i2=raw.indexOf(e);
        if(i1!==-1 && i2!==-1) return JSON.parse(raw.substring(i1+s.length, i2));
        return JSON.parse(raw.substring(raw.indexOf('{'), raw.lastIndexOf('}')+1));
    } catch(e){ return {status:'error', msg:"Erro Resposta."}; }
}

// AJAX
window.runTool = function(acao, inputId, outId, extraData={}, isSilent=false) {
    const host = inputId ? $(inputId).val() : '';
    const btn = $(event.target);
    const originalTxt = btn.html();
    const out = outId ? $(outId) : null;
    if(!host && acao !== 'meu_ip' && !isSilent) { alert("Preencha o campo."); return; }
    if(!isSilent) { btn.prop('disabled', true).html('...'); if(out) out.text('Processando...'); }
    $.ajax({
        url: 'api_tools.php', type: 'POST', dataType: 'text',
        data: { acao: acao, host: host, ...extraData },
        timeout: 0,
        success: function(raw) {
            if(!isSilent) btn.prop('disabled', false).html(originalTxt);
            const d = parseResponse(raw);
            const msg = d.msg || JSON.stringify(d);
            if(out) { out.text(msg).css('color', d.status==='ok'?'#4ade80':'#f87171'); out.scrollTop(0); }
        },
        error: function(xhr) {
            if(!isSilent) { btn.prop('disabled', false).html(originalTxt); if(out) out.text("Erro HTTP: "+xhr.status).css('color', '#ef4444'); }
        }
    });
};

// FUNÇÕES
window.runJWT=()=>{const t=$('#jwt-in').val().trim();if(!t)return alert("Token?");try{const p=t.split('.');if(p.length!==3)throw new Error("Inválido");$('#jwt-out').text(`HEADER:\n${JSON.stringify(JSON.parse(atob(p[0])),null,2)}\n\nPAYLOAD:\n${JSON.stringify(JSON.parse(atob(p[1])),null,2)}`).css('color','#4ade80');}catch(e){$('#jwt-out').text("Erro: "+e.message).css('color','#ef4444');}};
window.runHashID=()=>{const h=$('#hashid-in').val().trim().length;let t="Desconhecido";if(h===32)t="MD5/NTLM";else if(h===40)t="SHA-1";else if(h===64)t="SHA-256";else if(h===128)t="SHA-512";$('#hashid-out').text(`Tam: ${h}\nTipo: ${t}`).css('color','#fbbf24');};
window.runRegex=()=>{try{const m=$('#regex-text').val().match(new RegExp($('#regex-pattern').val(),"g"));$('#regex-out').text(m?`Match: ${m.join(', ')}`:"Nada.").css('color',m?'#4ade80':'#ef4444');}catch(e){$('#regex-out').text("Erro Regex");}};
window.runURLParser=()=>{try{const u=new URL($('#url-in').val());let r=`Proto: ${u.protocol}\nHost: ${u.hostname}\nPath: ${u.pathname}\nParams:\n`;u.searchParams.forEach((v,k)=>r+=`${k}: ${v}\n`);$('#url-out').text(r).css('color','#4ade80');}catch(e){$('#url-out').text("URL Inválida").css('color','#ef4444');}};

// ATALHOS
window.runPing = () => runTool('ping', '#ping-host', '#res-ping');
window.runTraceroute = () => runTool('traceroute', '#trace-host', '#res-trace');
window.runPortTest = () => runTool('porta', '#port-host', '#res-port', { port: $('#port-num').val() });
window.runDNS = () => runTool('dns', '#dns-host', '#res-dns');
window.runWhois = () => runTool('whois', '#whois-host', '#res-whois');
window.runHttpHeader = () => runTool('http_header', '#header-url', '#res-header');
window.runReverseDNS = () => runTool('reverse_dns', '#reverse-ip', '#res-reverse');
window.runAdminScan = () => runTool('admin_scan', '#scan-host', '#res-scan');

// OFFLINE
window.runHashGen=()=>{const v=$('#hash-input').val();if(!v){$('#res-md5,#res-sha1,#res-sha256').text('');return;}$('#res-md5').text(CryptoJS.MD5(v));$('#res-sha1').text(CryptoJS.SHA1(v));$('#res-sha256').text(CryptoJS.SHA256(v));};
window.formatJSON=()=>{try{const o=JSON.parse($('#json-in').val());$('#json-out').val(JSON.stringify(o,null,4)).css('color','#4ade80');}catch(e){$('#json-out').val(e).css('color','#ef4444');}};
window.minifyJSON=()=>{try{const o=JSON.parse($('#json-in').val());$('#json-out').val(JSON.stringify(o)).css('color','#4ade80');}catch(e){$('#json-out').val(e);}};
window.runDorkSearch=()=>{const k=$('#dork-keyword').val(),t=$('#dork-type').val();if(!k)return alert("Palavra?");let d="";if(t==1)d=`inurl:php?id= ${k}`;if(t==2)d=`"${k}" Warning: mysql_fetch_array()`;if(t==3)d=`site:${k} inurl:admin`;window.open('https://www.google.com/search?q='+encodeURIComponent(d),'_blank');};
window.convertTimestamp=()=>{const t=$('#ts-in').val();if(!t)return;$('#ts-out').val(new Date(t*1000).toLocaleString());};
window.setCurrentTimestamp=()=>{const n=Math.floor(Date.now()/1000);$('#ts-in').val(n);convertTimestamp();};
window.getDeviceInfo=()=>{const i=`UA: ${navigator.userAgent}\nRes: ${window.screen.width}x${window.screen.height}\nCores: ${navigator.hardwareConcurrency}`;$('#device-info-res').text(i);};
window.doBase64=(m)=>{try{const v=$('#encode-in').val();$('#encode-out').val(m==='enc'?btoa(v):atob(v));}catch(e){$('#encode-out').val("Erro");}};
window.doHex=(m)=>{const v=$('#encode-in').val();let h='';for(let i=0;i<v.length;i++)h+=v.charCodeAt(i).toString(16);$('#encode-out').val(h);};
window.runAES=(m)=>{const k=$('#aes-key').val();const t=$('#aes-in').val();if(!k)return alert("Chave?");try{if(m==='enc')$('#aes-out').text(CryptoJS.AES.encrypt(t,k).toString());else $('#aes-out').text(CryptoJS.AES.decrypt(t,k).toString(CryptoJS.enc.Utf8));}catch(e){$('#aes-out').text("Erro");}};
window.runIPCalc=()=>{try{const i=$('#calc-ip').val().split('.').reduce((a,b)=>(a<<8)|parseInt(b),0)>>>0;const c=$('#calc-mask').val();const m=(0xffffffff<<(32-c))>>>0;const n=(i&m)>>>0;const b=(n|(~m))>>>0;const s=x=>[(x>>>24)&255,(x>>>16)&255,(x>>>8)&255,x&255].join('.');$('#res-calc').text(`Rede: ${s(n)}\nBroad: ${s(b)}\nHosts: ${Math.pow(2,32-c)-2}`);}catch(e){$('#res-calc').text("Erro");}};
window.genPass=()=>{const c="abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%";let p="";for(let i=0;i<$('#pass-len').val();i++)p+=c.charAt(Math.floor(Math.random()*c.length));$('#res-pass').text(p).css('color','#4ade80');};
window.tabStego=(m)=>{$('.tab-btn').removeClass('active');$(event.target).addClass('active');if(m==='hide'){$('#stego-hide-panel').show();$('#stego-read-panel').hide();}else{$('#stego-hide-panel').hide();$('#stego-read-panel').show();}};
window.stegoWrite=function(){const f=document.getElementById('stego-upload-enc').files[0];const t=$('#stego-text').val();const p=$('#stego-pass').val();if(!f||!t)return alert("Dados?");let s=p?CryptoJS.AES.encrypt(t,p).toString():t;s+=":::END:::";const r=new FileReader();r.onload=function(e){const i=new Image();i.onload=function(){const c=document.createElement('canvas');const x=c.getContext('2d');c.width=i.width;c.height=i.height;x.drawImage(i,0,0);const d=x.getImageData(0,0,c.width,c.height);let b="";for(let j=0;j<s.length;j++)b+="00000000".substr(s.charCodeAt(j).toString(2).length)+s.charCodeAt(j).toString(2);if(b.length>d.data.length/4)return alert("Grande");let k=0;for(let j=0;j<d.data.length;j+=4){if(k<b.length){d.data[j]=(d.data[j]&0xFE)|parseInt(b[k]);k++;}else break;}x.putImageData(d,0,0);$('#stego-img-out').attr('src',c.toDataURL("image/png"));$('#stego-preview').show();};i.src=e.target.result;};r.readAsDataURL(f);};
window.stegoRead=function(){const f=document.getElementById('stego-upload-dec').files[0];const p=$('#stego-pass-dec').val();if(!f)return;const r=new FileReader();r.onload=function(e){const i=new Image();i.onload=function(){const c=document.createElement('canvas');const x=c.getContext('2d');c.width=i.width;c.height=i.height;x.drawImage(i,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let b="",res="";for(let j=0;j<d.length;j+=4){b+=(d[j]&1).toString();if(b.length===8){res+=String.fromCharCode(parseInt(b,2));b="";if(res.endsWith(":::END:::")){res=res.substring(0,res.length-9);break;}}}try{if(p)res=CryptoJS.AES.decrypt(res,p).toString(CryptoJS.enc.Utf8);}catch(e){} $('#stego-res').text(res||"Nada");};i.src=e.target.result;};r.readAsDataURL(f);};

// --- QR CODE CORRIGIDO (FUNDO TRANSPARENTE) ---
window.toggleQrInputs=()=>{const t=$('#qr-type').val();$('.qr-group').hide();$('#group-'+t).show();};

window.genQR = () => {
    if(typeof QRCode==='undefined')return alert("Erro lib QR");
    const t = $('#qr-type').val();
    const b = $('#qr-result'); 
    b.empty(); 
    b.removeClass('qr-multi-grid');
    const sz = parseInt($('#qr-res').val());

    // Configuração de cor com fundo transparente
    const qrConfig = {
        width: sz, 
        height: sz, 
        colorDark: "#000000", 
        colorLight: "transparent" // AQUI ESTÁ A MÁGICA
    };
    
    // Config menor para login (3 códigos)
    const qrConfigSmall = { ...qrConfig, width: 140, height: 140 };

    // 1. LOGIN (3 Códigos)
    if(t === 'login') {
        const u=$('#qr-user').val(); const p=$('#qr-pass').val();
        if(!u && !p) return alert("Preencha login ou senha");
        
        b.addClass('qr-multi-grid');
        const mk = (l,x) => {
            if(!x) return;
            const d=$('<div class="qr-item"><h4>'+l+'</h4><div class="c"></div></div>');
            b.append(d);
            // Cria o QR Code
            new QRCode(d.find('.c')[0], { ...qrConfigSmall, text: x });
        };
        if(u) mk("Login", u);
        if(p) mk("Senha", p);
        if(u && p) mk("Acesso Completo", `Login: ${u}\nSenha: ${p}`);
        return;
    }

    // 2. OUTROS TIPOS
    let txt = "";
    
    if(t === 'url') txt = $('#qr-urlval').val();
    if(t === 'wifi') {
        const s = $('#qr-ssid').val();
        const p = $('#qr-wifipass').val();
        const tp = $('#qr-wifi-type').val();
        if(!s) return alert("Nome da rede?");
        txt = `WIFI:S:${s};T:${tp};P:${p};;`;
    }
    if(t === 'pix') txt = $('#qr-pix-code').val();
    if(t === 'whatsapp') {
        const n = $('#qr-wanum').val().replace(/[^0-9]/g, '');
        const m = $('#qr-wamsg').val();
        txt = `https://wa.me/${n}?text=${encodeURIComponent(m)}`;
    }
    if(t === 'text') txt = $('#qr-txt-val').val();
    if(t === 'sms') txt = `SMSTO:${$('#qr-sms-tel').val()}:${$('#qr-sms-body').val()}`;
    if(t === 'email') txt = `mailto:${$('#qr-mail-to').val()}?subject=${$('#qr-mail-sub').val()}&body=${$('#qr-mail-body').val()}`;
    if(t === 'vcard') {
        txt = `BEGIN:VCARD\nVERSION:3.0\nN:${$('#qr-v-name').val()}\nTEL:${$('#qr-v-tel').val()}\nEMAIL:${$('#qr-v-email').val()}\nORG:${$('#qr-v-org').val()}\nEND:VCARD`;
    }

    if(!txt) return alert("Preencha os dados.");

    const d = $('<div class="qr-item"><div class="c"></div></div>');
    b.append(d);
    new QRCode(d.find('.c')[0], { ...qrConfig, text: txt });
};