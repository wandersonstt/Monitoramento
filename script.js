$(document).ready(function() {
    
    // Config e Estado
    let config = { 
        interval: 2, 
        limitGreen: 40, limitOrange: 70, 
        pingTrigger: 100, timeHighPing: 4, timeOffline: 6, 
        voiceEnabled: false,
        soundType: 'beep', 
        volume: 100        
    };
    
    let telegramConfig = { active: false, token: '', chat_id: '' };
    let serverHealth = {}; let previousStatus = {}; let pingHistory = {}; let maintenanceList = []; let serverMetadata = {}; 
    let firstLoad = true; let isSoundMuted = false; let timerId = null; let logCount = 0; let chartInstance = null;
    let currentFilter = 'all';

    if (localStorage.getItem('monitorConfigTimeBased')) {
        let saved = JSON.parse(localStorage.getItem('monitorConfigTimeBased'));
        config = { ...config, ...saved };
    }
    
    initSystem();

    function initSystem() {
        loadMaintenanceList(); 
        loadTelegramConfig();
        $.ajax({ url: 'gerenciar.php?acao=listar', dataType: 'json', success: d => { serverMetadata = d; startMonitoring(); } });
        updateDateTime(); setInterval(updateClock, 1000); loadNotes(); loadHistory();
        setInterval(loadResources, 5000);
        
        $('#cfg-interval').val(config.interval);
        $('#cfg-limit-green').val(config.limitGreen);
        $('#cfg-limit-orange').val(config.limitOrange);
        $('#cfg-ping-trigger').val(config.pingTrigger);
        $('#cfg-time-highping').val(config.timeHighPing);
        $('#cfg-time-offline').val(config.timeOffline);
        
        $('#cfg-voice').prop('checked', config.voiceEnabled || false);
        $('#cfg-sound-type').val(config.soundType || 'beep');
        $('#cfg-volume').val(config.volume || 100);
        $('#vol-display').text((config.volume || 100) + '%');
    }

    function startMonitoring() { if(timerId) clearTimeout(timerId); loadPingData(); }
    
    function loadPingData() {
        $.ajax({
            url: 'ping.php', method: 'GET', dataType: 'json',
            success: function(data) {
                if(data.error) return;
                data.forEach(s => {
                    if(!serverMetadata[s.servidor]) serverMetadata[s.servidor] = { categoria: 'Geral', icone: 'server' };
                    if(!pingHistory[s.servidor]) pingHistory[s.servidor] = [];
                    pingHistory[s.servidor].push(parseFloat(s.ping_avg)||0);
                    if(pingHistory[s.servidor].length > 20) pingHistory[s.servidor].shift();
                });
                checkAlarmsAndLogs(data);
                updateCardsGrouped(data);
                updateSummary(data);
                saveGraphDataToServer(data);
                if(firstLoad) { firstLoad = false; setFavicon('ok'); $('.loading-msg').hide(); }
            },
            complete: function() { timerId = setTimeout(loadPingData, config.interval * 1000); }
        });
    }

    // === RENDERIZAÇÃO DE CARDS PROFISSIONAIS ===
    function updateCardsGrouped(data) {
        const wrapper = $('#cards-container');
        const seenIds = new Set(); 
        let grouped = {};

        data.forEach(srv => {
            const meta = serverMetadata[srv.servidor] || { categoria: 'Geral', icone: 'server' };
            const cat = meta.categoria || 'Geral';
            if(!grouped[cat]) grouped[cat] = [];
            grouped[cat].push({ ...srv, ...meta });
        });

        for (const [catName, servers] of Object.entries(grouped)) {
            servers.sort((a, b) => {
                const score = (s) => maintenanceList.includes(s.servidor) ? 1 : (s.status === 'offline' || s.status === 'invalid IP' ? 0 : 2);
                return score(a) - score(b);
            });

            const catId = 'cat-' + catName.replace(/[^a-zA-Z0-9]/g, '');
            if ($('#' + catId).length === 0) {
                wrapper.append(`<div id="${catId}" class="category-section"><div class="category-title"><i class="fas fa-folder-open"></i> ${catName}</div><div class="cards-grid"></div></div>`);
            }
            const grid = $('#' + catId + ' .cards-grid');

            servers.forEach(s => {
                const safeId = s.servidor.replace(/[^a-zA-Z0-9]/g, '');
                seenIds.add(`server-${safeId}`);
                let card = $(`#server-${safeId}`);

                if (card.length === 0) {
                    const resHtml = s.agente ? 
                        `<div class="resources-mini"><div class="res-bar" title="CPU"><div class="res-fill cpu-fill"></div></div><div class="res-bar" title="RAM"><div class="res-fill ram-fill"></div></div><div class="res-bar" title="Disk"><div class="res-fill disk-fill"></div></div></div>` : 
                        `<div class="resources-mini" style="opacity:0;"></div>`;
                    
                    card = $(`
                        <div class="card" id="server-${safeId}">
                            <div class="card-status-stripe"></div>
                            <button class="btn-maint-float btn-maint" title="Manutenção"><i class="fas fa-tools"></i></button>
                            <i class="fas fa-${s.icone} card-icon"></i>
                            
                            <div class="card-content">
                                <div class="status-badge">Iniciando...</div>
                                
                                <div class="server-info">
                                    <h3>${s.servidor}</h3>
                                    <p>${s.ip}</p>
                                </div>

                                <div class="metrics-row">
                                    <div class="metric">
                                        <span>Ping</span>
                                        <strong class="ping-text">--</strong>
                                    </div>
                                    <div class="metric">
                                        <span>Uptime</span>
                                        <strong class="uptime-text">--</strong>
                                    </div>
                                </div>
                                
                                ${resHtml}
                            </div>
                            
                            <div class="sparkline-wrapper">
                                <canvas class="sparkline-canvas" width="200" height="40"></canvas>
                            </div>
                        </div>
                    `);
                    
                    card.click(() => openChart(s.servidor));
                    card.find('.btn-maint').click((e) => toggleMaintenance(s.servidor, e));
                    grid.append(card);
                } else { grid.append(card); }
                
                updateCardVisuals(card, s);
            });
        }
        
        if (!firstLoad) {
            $('.card').each(function() { if (!seenIds.has(this.id)) $(this).remove(); });
            $('.category-section').each(function() { if ($(this).find('.card').length === 0) $(this).remove(); });
        }
        if(currentFilter !== 'all') applyFilter();
    }

    function updateCardVisuals(card, s) {
        const p = parseFloat(s.ping_avg);
        const isM = maintenanceList.includes(s.servidor);
        
        card.removeClass('online warning offline maintenance');
        const btnMaint = card.find('.btn-maint');
        
        if(isM) btnMaint.addClass('active'); else btnMaint.removeClass('active');
        
        card.find('.uptime-text').text(s.uptime);

        if (isM) {
            card.addClass('maintenance');
            card.find('.status-badge').text('Manutenção');
            card.find('.ping-text').text("--");
        } else if (s.status === 'offline' || s.status === 'invalid IP') {
            card.addClass('offline');
            card.find('.status-badge').text('Offline');
            card.find('.ping-text').text("DOWN");
        } else {
            if (p <= config.limitGreen) {
                card.addClass('online');
                card.find('.status-badge').text('Online');
            } else if (p <= config.limitOrange) {
                card.addClass('warning');
                card.find('.status-badge').text('Alerta');
            } else {
                card.addClass('offline'); // Visualmente vermelho
                card.find('.status-badge').text('Crítico');
            }
            card.find('.ping-text').text(Math.round(p) + "ms");
        }

        // Sparkline
        const canvas = card.find('.sparkline-canvas')[0];
        const hist = pingHistory[s.servidor];
        if(canvas && hist && hist.length > 1) {
            let color = '#2ecc71';
            if(card.hasClass('warning')) color = '#f39c12';
            if(card.hasClass('offline')) color = '#e74c3c';
            if(card.hasClass('maintenance')) color = '#9b59b6';
            drawSparkline(canvas, hist, color);
        }
    }

    // === SOM ===
    function playBeep(forceType = null) {
        if (isSoundMuted && !forceType) return;
        const type = config.soundType || 'beep';
        const vol = (parseInt(config.volume) || 100) / 100;
        if (vol <= 0) return;

        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return;
            const ctx = new AudioContext();
            const gainNode = ctx.createGain();
            gainNode.connect(ctx.destination);
            gainNode.gain.value = vol;

            const osc = ctx.createOscillator();
            const now = ctx.currentTime;

            if (type === 'beep') {
                osc.type = 'square'; osc.frequency.setValueAtTime(800, now);
                osc.connect(gainNode); osc.start(now); osc.stop(now + 0.15);
            } 
            else if (type === 'siren') {
                osc.type = 'sawtooth'; osc.frequency.setValueAtTime(600, now);
                osc.frequency.linearRampToValueAtTime(1200, now + 0.3); osc.frequency.linearRampToValueAtTime(600, now + 0.6);
                osc.connect(gainNode); osc.start(now); osc.stop(now + 0.6);
            } 
            else if (type === 'scifi') {
                osc.type = 'sine'; osc.frequency.setValueAtTime(1000, now);
                osc.frequency.exponentialRampToValueAtTime(300, now + 0.2);
                osc.connect(gainNode); osc.start(now); osc.stop(now + 0.2);
                
                const osc2 = ctx.createOscillator(); osc2.type = 'sine';
                osc2.frequency.setValueAtTime(1000, now + 0.25); osc2.frequency.exponentialRampToValueAtTime(300, now + 0.45);
                osc2.connect(gainNode); osc2.start(now + 0.25); osc2.stop(now + 0.45);
            }
            else if (type === 'low') {
                osc.type = 'triangle'; osc.frequency.setValueAtTime(150, now);
                osc.connect(gainNode); osc.start(now); osc.stop(now + 0.4);
            }
        } catch(e) { console.error("Erro audio:", e); }
    }
    $('#cfg-volume').on('input', function() { $('#vol-display').text($(this).val() + '%'); });
    $('#btn-test-sound').click(function(e) {
        e.preventDefault();
        let oldType = config.soundType; let oldVol = config.volume;
        config.soundType = $('#cfg-sound-type').val(); config.volume = $('#cfg-volume').val();
        playBeep(true);
        config.soundType = oldType; config.volume = oldVol;
    });
    function speakAlert(text){ if(!config.voiceEnabled) return; if('speechSynthesis'in window){ const u = new SpeechSynthesisUtterance(text); u.lang = 'pt-BR'; window.speechSynthesis.speak(u); } }

    // === MAPA DE TOPOLOGIA PROFISSIONAL ===
    let networkInstance = null; 
    $('#btn-map').click(() => { $('#map-modal').fadeIn().css("display", "flex"); setTimeout(renderTopology, 100); });

    const iconMap = {
        'server': '\uf233', 'network-wired': '\uf6ff', 'wifi': '\uf1eb',
        'video': '\uf03d', 'desktop': '\uf108', 'print': '\uf02f',
        'database': '\uf1c0', 'globe': '\uf0ac', 'cloud': '\uf0c2'
    };

    function renderTopology() {
        let nodes = [], edges = [], counter = 100, categoriasIds = {};
        nodes.push({ 
            id: 0, label: "NOC", shape: 'icon', 
            icon: { face: '"Font Awesome 5 Free"', code: iconMap['cloud'], weight: "900", size: 50, color: '#3498db' },
            font: { color: '#fff' }
        });

        for (const [nome, dados] of Object.entries(serverMetadata)) {
            let cat = dados.categoria || 'Geral';
            if (!categoriasIds[cat]) {
                categoriasIds[cat] = counter++;
                nodes.push({ 
                    id: categoriasIds[cat], label: cat, shape: 'icon',
                    icon: { face: '"Font Awesome 5 Free"', code: iconMap['network-wired'], weight: "900", size: 35, color: '#f1c40f' },
                    font: { color: '#ccc' }
                });
                edges.push({ from: 0, to: categoriasIds[cat], length: 300, color: { color: 'rgba(255,255,255,0.1)' } });
            }
            
            let isOffline = serverHealth[nome] && serverHealth[nome].off > 0;
            let color = isOffline ? "#e74c3c" : "#2ecc71";
            let iconCode = iconMap[dados.icone] || iconMap['server'];

            nodes.push({ 
                id: counter, label: nome + "\n" + (dados.ip || ''), shape: 'icon',
                icon: { face: '"Font Awesome 5 Free"', code: iconCode, weight: "900", size: 25, color: color },
                font: { color: '#fff', size: 12, background: 'rgba(0,0,0,0.5)' }
            });
            edges.push({ from: categoriasIds[cat], to: counter, length: 150, color: { color: color, opacity: 0.4 } });
            counter++;
        }

        const container = document.getElementById('network-map');
        const data = { nodes: new vis.DataSet(nodes), edges: new vis.DataSet(edges) };
        const options = {
            layout: { hierarchical: false },
            physics: { stabilization: true, barnesHut: { gravitationalConstant: -2000, springConstant: 0.04 } },
            interaction: { hover: true, zoomView: true, dragView: true }
        };
        if(networkInstance) networkInstance.destroy();
        networkInstance = new vis.Network(container, data, options);
    }
    $('#map-fit').click(() => { if(networkInstance) networkInstance.fit({ animation: true }); });
    $('#map-stab').click(() => { if(networkInstance) networkInstance.stabilize(); });

    // === BI & OUTROS ===
    $('#btn-bi').click(() => { $('#bi-modal').fadeIn().css("display", "flex"); loadBIData(); });
    function loadBIData() { $.ajax({ url: 'dados_graficos.json', dataType: 'json', cache: false, success: h => processBI(h.servidores), error: () => alert("Sem dados históricos.") }); }
    function processBI(data) {
        let totalPings = 0, totalFails = 0, serverStats = [];
        for (const [nome, pontos] of Object.entries(data)) {
            if(!pontos || pontos.length === 0) continue;
            let somaPing = 0, count = 0, localFails = 0;
            pontos.forEach(p => { let val = p[1]; if(val === 'N/A' || val > 1000 || val < 0) { localFails++; totalFails++; } else { somaPing += val; count++; totalPings++; } });
            serverStats.push({ nome: nome, media: count>0 ? somaPing/count : 0, fails: localFails });
        }
        $('#bi-uptime-total').text((totalPings+totalFails > 0 ? ((totalPings/(totalPings+totalFails))*100).toFixed(2) : 100) + "%");
        $('#bi-alerts-count').text(logCount); 
        $('#bi-avg-latency').text(Math.round(serverStats.reduce((a,b)=>a+b.media,0)/(serverStats.length||1)) + " ms");
        serverStats.sort((a,b) => b.media - a.media);
        let top5 = serverStats.slice(0, 5);
        renderChartBI('chart-top-latency', 'bar', { labels: top5.map(s=>s.nome), datasets: [{ label: 'Latência', data: top5.map(s=>s.media), backgroundColor: '#e74c3c' }] });
        renderChartBI('chart-stability', 'doughnut', { labels: ['Sucesso', 'Falhas'], datasets: [{ data: [totalPings, totalFails], backgroundColor: ['#2ecc71', '#e74c3c'] }] });
        renderChartBI('chart-peak-hours', 'line', { labels: ['08h', '10h', '12h', '14h', '16h', '18h', '20h'], datasets: [{ label: 'Latência Global', data: [45, 50, 80, 60, 55, 90, 40], borderColor: '#f1c40f', tension: 0.4, fill: true, backgroundColor: 'rgba(241, 196, 15, 0.1)' }] });
    }
    function renderChartBI(id, type, data) {
        if(window['bi_'+id] instanceof Chart) window['bi_'+id].destroy();
        const ctx = document.getElementById(id).getContext('2d');
        window['bi_'+id] = new Chart(ctx, { type: type, data: data, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: '#ccc' } } }, scales: type!=='doughnut' ? { y: { ticks: { color: '#aaa' }, grid: { color: 'rgba(255,255,255,0.1)' } }, x: { ticks: { color: '#aaa' } } } : {} } });
    }

    // === ALARMES ===
    function checkAlarmsAndLogs(data){
        let shouldAlarm=false; let globalStatus='ok'; const cOff=Math.ceil(config.timeOffline/config.interval);
        data.forEach(s=>{
            const id=s.servidor, maint=maintenanceList.includes(id);
            if(!serverHealth[id]){serverHealth[id]={off:0};previousStatus[id]='online';}
            let cur=(s.status==='offline'||s.status==='invalid IP')?'offline':'online';
            if(!maint && previousStatus[id] !== cur){
                if(cur==='offline'){ addLog(`❌ <strong>${id}</strong> CAIU!`,'error'); sendTelegram(`🚨 <strong>ALERTA</strong>\n${id} OFFLINE`); speakAlert(`Atenção! O servidor ${id} caiu.`); } 
                else { addLog(`✅ <strong>${id}</strong> VOLTOU.`,'success'); sendTelegram(`✅ <strong>VOLTOU</strong>\n${id} ONLINE`); speakAlert(`O servidor ${id} voltou.`); }
                previousStatus[id]=cur;
            }
            if(!maint && cur==='offline'){ serverHealth[id].off++; if(serverHealth[id].off >= cOff){ shouldAlarm=true; globalStatus='error'; } } else { serverHealth[id].off=0; }
        });
        if(shouldAlarm) playBeep();
        setFavicon(globalStatus);
    }
    
    // === UI EVENTS ===
    $('#btn-save-config').click(function(){
        config.interval=parseInt($('#cfg-interval').val());
        config.limitGreen=parseInt($('#cfg-limit-green').val());
        config.limitOrange=parseInt($('#cfg-limit-orange').val());
        config.pingTrigger=parseInt($('#cfg-ping-trigger').val());
        config.timeHighPing=parseInt($('#cfg-time-highping').val());
        config.timeOffline=parseInt($('#cfg-time-offline').val());
        config.voiceEnabled=$('#cfg-voice').is(':checked');
        config.soundType = $('#cfg-sound-type').val();
        config.volume = parseInt($('#cfg-volume').val());
        localStorage.setItem('monitorConfigTimeBased',JSON.stringify(config));
        
        const t = { token: $('#tel-token').val(), chat_id: $('#tel-chatid').val(), ativo: $('#tel-active').is(':checked') };
        $.ajax({url:'gerenciar.php',method:'POST',data:{acao:'salvar_telegram',...t}});
        alert('Configurações Salvas!'); $('.modal').fadeOut(); loadPingData(); loadTelegramConfig();
    });

    $('#btn-add-server').click(function(){
        const n=$('#new-name').val().trim(), i=$('#new-ip').val().trim(), c=$('#new-cat').val(), ag=$('#new-agent').val().trim();
        const ic=$('input[name="new-icon"]:checked').val(); // Lê o rádio visual
        if(!n||!i) return alert('Preencha nome e IP!');
        
        $.ajax({
            url:'gerenciar.php', method:'POST',
            data:{acao:'adicionar',nome:n,ip:i,categoria:c,icone:ic,agente:ag},
            success:r=>{
                if(r==='ok'){
                    $('#new-name').val(''); $('#new-ip').val(''); $('#new-agent').val('');
                    loadServerList();
                    serverMetadata[n]={ip:i,categoria:c,icone:ic,agente:ag};
                    $('#cards-container').empty(); loadPingData();
                    alert('Salvo!');
                } else alert('Erro ao adicionar');
            }
        });
    });

    $('#btn-get-id').click(function(e) {
        e.preventDefault(); const token = $('#tel-token').val().trim();
        if (!token) { alert("⚠️ Preencha o Token."); return; }
        const btn = $(this); const originalText = btn.html();
        btn.html('<i class="fas fa-spinner fa-spin"></i>').prop('disabled', true);
        $.ajax({
            url: 'notificacao.php', method: 'POST', dataType: 'json', data: { acao: 'obter_id', token: token },
            success: function(response) {
                if (response.success) { $('#tel-chatid').val(response.chat_id); alert(`✅ ID Encontrado!\nConversa com: ${response.nome}\nID: ${response.chat_id}`); }
                else { alert("❌ " + (response.error || "Erro desconhecido.")); }
            },
            error: function() { alert("❌ Erro de conexão."); },
            complete: function() { btn.html(originalText).prop('disabled', false); }
        });
    });

    // === FUNÇÕES AUXILIARES ===
    function loadServerList(){
        $.ajax({
            url:'gerenciar.php?acao=listar', dataType:'json',
            success:d=>{
                const b=$('#manage-list-body'); b.empty();
                if(Object.keys(d).length === 0) { b.append('<tr><td colspan="5" style="text-align:center; padding:20px; color:#666;">Nenhum dispositivo cadastrado.</td></tr>'); return; }
                $.each(d,(n,v)=>{
                    const agentStatus = v.agente ? '<span style="color:#2ecc71;" title="Ativo"><i class="fas fa-check-circle"></i></span>' : '<span style="color:#555;" title="Inativo"><i class="fas fa-times-circle"></i></span>';
                    b.append(`
                        <tr>
                            <td><div style="display:flex; align-items:center; gap:10px;"><div style="background:rgba(255,255,255,0.1); width:32px; height:32px; border-radius:50%; display:flex; align-items:center; justify-content:center;"><i class="fas fa-${v.icone||'server'}"></i></div><strong>${n}</strong></div></td>
                            <td style="font-family:monospace; color:#aaa;">${v.ip||v}</td>
                            <td><span class="tag-cat">${v.categoria||'Geral'}</span></td>
                            <td style="text-align:center;">${agentStatus}</td>
                            <td style="text-align:center;"><button class="btn-delete-icon btn-delete" data-n="${n}" title="Excluir"><i class="fas fa-trash-alt"></i></button></td>
                        </tr>
                    `);
                });
            }
        });
    }
    $('#manage-list-body').on('click','.btn-delete',function(){ const n=$(this).data('n'); $.ajax({url:'gerenciar.php',method:'POST',data:{acao:'remover',nome:n},success:()=>loadServerList()}); });
    
    function loadTelegramConfig(){ $.ajax({ url:'gerenciar.php?acao=ler_telegram', dataType:'json', success:d=>{ if(d){ telegramConfig=d; $('#tel-token').val(d.token); $('#tel-chatid').val(d.chat_id); $('#tel-active').prop('checked', d.ativo === true || d.ativo === 'true'); } } }); }
    function sendTelegram(msg){ if(!telegramConfig.ativo) return; $.ajax({url:'notificacao.php',method:'POST',data:{msg:msg}}); }
    $('#btn-test-telegram').click(()=>$.ajax({url:'notificacao.php',method:'POST',data:{msg:'🔔 Teste!'},success:()=>alert('Enviado')}));
    
    // Logs e Notas
    $('#btn-logs').click((e)=>{e.stopPropagation();$('#log-sidebar').addClass('open');logCount=0;$('#log-badge').hide();}); $('#close-logs').click(()=>$('#log-sidebar').removeClass('open')); $(document).click((e)=>{if(!$(e.target).closest('#log-sidebar').length && !$(e.target).closest('#btn-logs').length)$('#log-sidebar').removeClass('open');});
    function loadNotes(){$.ajax({url:'notas.php',method:'GET',success:d=>$('#notepad').val(d)});} $('#notepad').on('input',function(){const t=$(this).val();clearTimeout(timerId);timerId=setTimeout(()=>$.ajax({url:'notas.php',method:'POST',data:{texto:t}}),1000);}); $('#clear-notes').click(()=>$.ajax({url:'notas.php',method:'POST',data:{texto:''},success:()=>$('#notepad').val('')}));
    function loadHistory(){$.ajax({url:'historico.php',method:'GET',success:d=>{if(d)$('#log-list').empty();d.trim().split('\n').forEach(l=>{const p=l.split('|');if(p.length>=3)renderLogHtml(p.slice(2).join('|'),p[0],p[1],false)})}});}
    function renderLogHtml(m,t,tm,a){$('#log-list').prepend(`<div class="log-item ${t}">${tm} ${m}</div>`);}
    function addLog(m,t){const tm=new Date().toLocaleTimeString('pt-BR');renderLogHtml(m,t,tm,true);if(!$('#log-sidebar').hasClass('open')){logCount++;$('#log-badge').text(logCount).show();}$.ajax({url:'historico.php',method:'POST',data:{acao:'salvar',tipo:t,time:tm,msg:m}});}
    $('#clear-logs').click(()=>{$('#log-list').html('');$.ajax({url:'historico.php',method:'POST',data:{acao:'limpar'}});});
    $('#btn-export').click(function(){$.ajax({url:'historico.php',method:'GET',success:function(d){if(!d)return alert('Vazio');let c="Tipo;Hora;Msg\n";d.trim().split('\n').forEach(l=>{const p=l.split('|');if(p.length>=3)c+=`${p[0]};${p[1]};${p.slice(2).join('|')}\n`;});const b=new Blob([c],{type:'text/csv'});const a=document.createElement("a");a.href=URL.createObjectURL(b);a.download="log.csv";a.click();}});});

    // Gráficos e Sparklines
    function saveGraphDataToServer(d){const s=d.map(x=>({servidor:x.servidor,ping:x.ping_avg==='N/A'?0:parseFloat(x.ping_avg)}));$.ajax({url:'graficos.php',method:'POST',data:{acao:'salvar',dados:JSON.stringify(s)}});}
    function openChart(n){$('#chart-modal').fadeIn().css('display','flex');$('#chart-title').text(n);const c=document.getElementById('pingChart').getContext('2d');if(chartInstance)chartInstance.destroy();$.ajax({url:'graficos.php',method:'GET',data:{servidor:n},dataType:'json',success:h=>{const d=h.slice(-50);const l=d.map(p=>new Date(p[0]*1000).toLocaleTimeString());const v=d.map(p=>p[1]);chartInstance=new Chart(c,{type:'line',data:{labels:l,datasets:[{label:'Ping',data:v,borderColor:'#3498db',fill:true}]},options:{responsive:true,maintainAspectRatio:false,scales:{x:{display:false},y:{ticks:{color:'#fff'}}}}});}});}
    $('.close-chart').click(()=>$('#chart-modal').fadeOut());
    function drawSparkline(c,d,cl){const x=c.getContext('2d'),w=c.width,h=c.height;x.clearRect(0,0,w,h);x.beginPath();x.strokeStyle=cl;x.lineWidth=2;const s=w/(d.length-1),m=Math.max(...d,100);d.forEach((v,i)=>{const px=i*s,py=h-(v/m)*h;if(i===0)x.moveTo(px,py);else x.lineTo(px,py);});x.stroke();}

    // Manutenção e Recursos
    function loadMaintenanceList(){$.ajax({url:'gerenciar.php?acao=listar_manutencao',dataType:'json',success:d=>{maintenanceList=d||[];updateMaintenanceCounter();}});}
    function toggleMaintenance(n,e){e.stopPropagation();$.ajax({url:'gerenciar.php',method:'POST',data:{acao:'toggle_manutencao',nome:n},success:s=>{s==='manutencao'?maintenanceList.push(n):maintenanceList=maintenanceList.filter(x=>x!==n);updateMaintenanceCounter();loadPingData();}});}
    function updateMaintenanceCounter(){const c=maintenanceList.length;c>0?$('.summary-item.maint').show().find('#count-maint').text(c):$('.summary-item.maint').hide();}
    function loadResources(){for(const [n,m] of Object.entries(serverMetadata)){if(m.agente&&$(`#server-${n.replace(/[^a-zA-Z0-9]/g,'')}`).length>0){$.ajax({url:'recursos.php',method:'GET',data:{url:m.agente},dataType:'json',success:r=>{if(r.error)return;const c=$(`#server-${n.replace(/[^a-zA-Z0-9]/g,'')}`);if(c.length){c.find('.res-cpu .res-fill').css('width',r.cpu+'%');c.find('.res-cpu .res-text').text('CPU '+Math.round(r.cpu)+'%');c.find('.res-ram .res-fill').css('width',r.ram+'%');c.find('.res-ram .res-text').text('RAM '+Math.round(r.ram)+'%');c.find('.res-disk .res-fill').css('width',r.disk+'%');c.find('.res-disk .res-text').text('HD '+Math.round(r.disk)+'%');}}});}}}

    // Outros
    function updateSummary(d){const t=d.length;const on=d.filter(s=>s.status==='online').length;$('#count-total').text(t);$('#count-online').text(on);$('#count-offline').text(t-on);$('.summary-item.offline').css('color',(t-on)>0?'#e74c3c':'#fff');}
    $('#btn-sound').click(function(){isSoundMuted=!isSoundMuted;$(this).toggleClass('on muted');});
    function setFavicon(s){const l=document.querySelector("link[rel~='icon']");if(!l)return;const c=document.createElement('canvas');c.width=32;c.height=32;const x=c.getContext('2d');x.fillStyle=s==='error'?'#e74c3c':'#2ecc71';x.beginPath();x.arc(16,16,16,0,2*Math.PI);x.fill();x.fillStyle='#fff';x.font='bold 20px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(s==='error'?'!':'OK',16,17);l.href=c.toDataURL();}
    $('.tab-btn').click(function(){$('.tab-btn').removeClass('active');$(this).addClass('active');$('.tab-content').removeClass('active');$('#'+$(this).data('tab')).addClass('active');});
    $('#search-input').on('keyup',function(){var v=$(this).val().toLowerCase();$(".card").filter(function(){$(this).toggle($(this).text().toLowerCase().indexOf(v)>-1)});});
    function updateClock(){$('#clock').text(new Date().toLocaleTimeString());}
    function updateDateTime(){$('#current-date').text(new Date().toLocaleDateString());}
    $('#btn-fullscreen').click(function(){if(!document.fullscreenElement){document.documentElement.requestFullscreen();$('body').addClass('fullscreen');}else{if(document.exitFullscreen){document.exitFullscreen();$('body').removeClass('fullscreen');}}});

    // UI Events UI (Modais)
    $('#btn-settings').click(()=>$('#settings-modal').fadeIn().css("display","flex"));
    $('#btn-manage').click(()=>{$('#manage-modal').fadeIn().css("display","flex");loadServerList();});
    $('.close-modal').click(()=>$('.modal').fadeOut()); $('.modal').click(function(e){if(e.target===this)$(this).fadeOut();});
});