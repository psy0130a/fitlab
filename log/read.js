'use strict';
const welcome = document.getElementById('welcome');
const statusText = document.getElementById('message');
function message(title, body, retry) {
    welcome.querySelector('h1').textContent = title;
    statusText.textContent = body;
    if (retry) {
        const button = document.createElement('button');
        button.textContent = '重新打开';
        button.onclick = () => location.reload();
        welcome.appendChild(button);
    }
}
function showDemo(img) {
    if (document.getElementById('zoom')) return;
    const item = img.closest('article');
    const popup = document.createElement('div');
    popup.id = 'zoom';
    popup.setAttribute('role','dialog');
    popup.setAttribute('aria-modal','true');
    popup.setAttribute('aria-label',img.alt);
    const box = document.createElement('div');
    const title = document.createElement('h2');
    title.textContent = img.alt;
    const rows = document.createElement('p');
    const date = item.closest('section').querySelector('h2').textContent;
    const values = Array.from(item.querySelectorAll('tbody tr'), tr => {
        const cells = Array.from(tr.cells,c=>c.textContent);
        return cells[2] + ' · ' + cells[0] + ' 组 × ' + cells[1];
    });
    rows.textContent = date + '　' + values.join('\n');
    if (item.querySelector('small')) rows.textContent += '\n'+item.querySelector('small').textContent;
    const button = document.createElement('button');
    button.textContent = '返回训练记录';
    box.append(img.cloneNode(),title,rows,button);
    popup.appendChild(box);
    const done = () => { popup.remove(); document.documentElement.classList.remove("zoomed"); img.focus({preventScroll:true}); };
    button.onclick = done;
    popup.onclick = e => {if(e.target === popup)done();};
    popup.onkeydown = e => {if (e.key === 'Escape')done(); if (e.key === 'Tab')e.preventDefault();};
    document.body.appendChild(popup);
    document.documentElement.classList.add("zoomed");
    button.focus({preventScroll:true});
}
function mount(text, key) {
    const doc = new DOMParser().parseFromString(text,'text/html');
    const main = doc.querySelector('main#top');
    if (!main || main.querySelector('script,iframe,form,object,video,embed,link') ||
        !main.querySelector('section article img[data-motion]')) throw Error();
    const style = document.createElement('style');
    style.textContent = doc.querySelector('style').textContent;
    document.head.insertBefore(style,document.querySelector('link'));
    main.querySelector('.key').textContent = '点日期查看课程，点动图放大。同日有多节课时，只保留较晚的一节。示范来自 App，姿势保持类动作的变化较小。';
    main.querySelectorAll('.back').forEach(a=>{a.textContent='返回日期';});
    main.querySelectorAll('a').forEach(a=>{
        const id = a.getAttribute('href').slice(1);
        a.setAttribute('href','#');
        a.addEventListener('click',e=>{
            e.preventDefault();
            const target = document.getElementById(id);
            if (!target) return;
            const last = main.querySelector('.focus-record');
            if (last) last.classList.remove('focus-record');
            if (target.tagName==='ARTICLE') target.classList.add('focus-record');
            target.scrollIntoView({block:'start'});
            const section = target.closest('section');
            if (section) load(section);
        });
    });

    const sections = Array.from(main.querySelectorAll('section'));
    const load = section => {
        if (section.dataset.loading || section.dataset.done) return;
        section.dataset.loading = '1';
        const filename = 'm' + sections.indexOf(section) + '.bin';
        const pictures = Array.from(section.querySelectorAll('.pic img'));
        const buttons = Array.from(section.querySelectorAll('.pic button'));
        buttons.forEach(button=>{
            button.disabled = true;
            button.textContent = '加载中…';
        });
        readFile(filename, key).then(bytes=>{
            const view = new DataView(bytes);
            let pos = 0;
            const frames = pictures.map(() => {
                const length = view.getUint32(pos);
                pos += 4;
                if (!length || pos + length > bytes.byteLength) throw Error();
                const webp = new Uint8Array(bytes, pos, length);
                pos += length;
                return new Blob([webp], {type:'image/webp'});
            });
            if (pos !== bytes.byteLength) throw Error();
            pictures.forEach((pic,i)=>{
                pic.onload = () => {buttons[i].remove(); pic.hidden = false;};
                pic.onerror = () => {buttons[i].textContent='无法播放';};
                pic.src = URL.createObjectURL(frames[i]);
            });
            section.dataset.done = '1';
        }).catch(()=>{
            buttons.forEach(button=>{
                button.disabled = false;
                button.textContent = '重试动图';
                button.onclick = () => load(section);
            });
        }).finally(()=>{delete section.dataset.loading;});
    };
    main.querySelectorAll('.pic img').forEach(img=>{
        img.hidden = true;
        const holder = document.createElement('button');
        holder.disabled = true;
        holder.textContent = '加载中…';
        img.before(holder);
        img.tabIndex = 0;
        img.setAttribute('role','button');
        img.setAttribute('aria-label','放大演示 '+img.alt);
        img.onclick = ()=>showDemo(img);
        img.onkeydown = e => {
            if (e.key==='Enter'||e.key===' ') {e.preventDefault(); showDemo(img);}
        };
    });
    welcome.replaceWith(main);
    document.title = doc.title;
    document.documentElement.dataset.view = 'ready';
    if ('IntersectionObserver' in window) {
        const near = new IntersectionObserver(entries=>{
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                near.unobserve(entry.target);
                load(entry.target);
            }
        }, {rootMargin:'640px 0px'});
        sections.forEach(section=>near.observe(section));
    } else {
        sections.forEach(load);
    }
}
async function readFile(name,key) {
    const abort = new AbortController();
    const timer = setTimeout(()=>abort.abort(),30000);
    let bytes;
    try {
        const response = await fetch('./'+name, {
            credentials:'omit', referrerPolicy:'no-referrer', signal:abort.signal
        });
        if (!response.ok) throw Error();
        bytes = new Uint8Array(await response.arrayBuffer());
    } catch {
        throw Error('network');
    } finally {
        clearTimeout(timer);
    }
    const params = {name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:new TextEncoder().encode(name)};
    return crypto.subtle.decrypt(params,key,bytes.subarray(12));
}
function requestLink(invalid) {
    message(invalid?'无法打开这份档案':'需要完整分享链接','请在微信里长按原消息，复制包含 # 和后面字符的完整链接，粘贴到下方。');
    const field = document.createElement('input');
    field.type = 'password';
    field.autocomplete = 'off';
    field.spellcheck = false;
    field.placeholder = '粘贴完整分享链接';
    field.setAttribute('aria-label',field.placeholder);
    const open = document.createElement('button');
    open.textContent = '查看训练档案';
    const note = document.createElement('small');
    note.textContent = '链接仅在当前设备上解析。拿到完整链接的人都能查看记录。';
    open.onclick = () => {
        const found = /(?:^|#)([a-f0-9]{32})$/i.exec(field.value.trim());
        if (!found) {statusText.textContent='链接不完整，请重新复制原消息。';field.focus();return;}
        field.value = '';
        const local = new URL(location.href);
        local.hash=found[1];
        history.replaceState(null,'',local.href);
        location.reload();
    };
    field.onkeydown = e => {if(e.key==='Enter')open.click();};
    welcome.append(field,open,note);
}
async function openLog() {
    const match = /^#([a-f0-9]{32})(?:[?&].*)?$/i.exec(location.hash);
    if (!match) return requestLink(false);
    if (!window.crypto || !crypto.subtle) return message('请在浏览器中打开','请点微信右上角菜单，选择在系统浏览器中打开完整链接。');
    try {
        const raw = Uint8Array.from(match[1].match(/../g),n=>parseInt(n,16));
        const key = await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['decrypt']);
        const sheet = await readFile('sheet.bin',key);
        mount(new TextDecoder().decode(sheet),key);
    } catch (err) {
        if (err.message==='network') return message('暂时无法加载记录','请检查网络后重试。',true);
        requestLink(true);
    }
}
window.addEventListener('hashchange',()=>location.reload());
openLog();
