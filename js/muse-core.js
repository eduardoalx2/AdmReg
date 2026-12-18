/**
 * js/muse-core.js — Núcleo compartilhado da Interface de IA (Região 655)
 *
 * Regras atendidas:
 *  - Reutiliza exatamente o mesmo Firebase Auth e Firestore (firebase-config.js).
 *  - Respeita exatamente as mesmas permissões das páginas de origem (incluindo
 *    configuracoes/layout, hierarquia, status 'Ativo' e trava por userIgreja).
 *  - Não altera nenhum arquivo do painel gráfico.
 */

import { auth, db } from '../firebase-config.js';
import {
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut
} from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";
import {
    collection,
    query,
    where,
    getDocs,
    doc,
    getDoc
} from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";

export { auth, db };

export const HIERARQUIA = {
    admin: 100,
    secretario: 90,
    superintendente: 80,
    pastor_titular: 70,
    coordenador: 60,
    obreiro: 50,
    membro: 10
};

export const PERM_MIN_LEVEL = {
    admin: 100, secretario: 90, superintendente: 80, pastor_titular: 70, coordenador: 60, obreiro: 50, membro: 10,
    pastores: 80, igrejas: 80, saldo_virada: 70, gerenciar_saldos: 90, recibos: 80, gerenciar_recibos: 90,
    dash_recibos: 80, dash_saldos: 80, agenda: 80, gestao_eventos: 80, presenca: 80, controle_presencas: 80,
    debitos_manuais: 90, relatorio_pendencias: 90, pendencias: 90, sorteio: 80, coordenadorias: 90,
    controle_avisos: 70, relatorio_avisos: 70,
    levantamento_copel: 70, relatorio_copel: 80
};

export const MUSE_PAGES = [
    { href: 'muse-lite.html', label: 'Início', origem: null },
    { href: 'muse-dashsaldo.html', label: 'Dash Saldos', origem: 'dashsaldo.html' },
    { href: 'muse-recibos.html', label: 'Emitir Recibo', origem: 'recibosreg655.html' },
    { href: 'muse-editarrecibos.html', label: 'Gerenciar Recibos', origem: 'editarrecibos.html' },
    { href: 'muse-recibos-detalhados.html', label: 'Recibos Detalhados', origem: 'recibos_detalhados.html' },
    { href: 'muse-saldovirada.html', label: 'Saldo de Virada', origem: 'saldodeviradareg655.html' },
    { href: 'muse-gerenciar-saldos.html', label: 'Gerenciar Saldos', origem: 'gerenciar_saldos.html' },
    { href: 'muse-pendencias.html', label: 'Pendências Rápidas', origem: 'pendenciasreg655.html' },
    { href: 'muse-debitos-manuais.html', label: 'Pendências Manuais', origem: 'debitos_manuais.html' },
    { href: 'muse-pendencias-contabeis.html', label: 'Pendências Contábeis', origem: 'pendenciascontabeismaster.html' }
];

// --- Utilitários gerais ---

export function escHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function fmtBRL(val) {
    const num = Number(val) || 0;
    return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function parseNum(val) {
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    if (val === null || val === undefined || val === '') return 0;
    const s = String(val).trim();
    if (/^-?\d+(\.\d+)?$/.test(s)) return parseFloat(s) || 0;
    const clean = s.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
    return parseFloat(clean) || 0;
}

export function getUrlParams() {
    const sp = new URLSearchParams(window.location.search);
    return {
        igreja: (sp.get('igreja') || '').trim(),
        mes: (sp.get('mes') || sp.get('ref') || sp.get('competencia') || '').trim(),
        status: (sp.get('status') || '').trim(),
        busca: (sp.get('busca') || sp.get('q') || '').trim(),
        ciente: (sp.get('ciente') || '').trim(),
        pdf: (sp.get('pdf') || '').trim(),
        modo: (sp.get('modo') || '').trim(),
        id: (sp.get('id') || '').trim(),
        pendenciaId: (sp.get('pendenciaId') || '').trim(),
        pagIdx: sp.get('pagIdx'),
        raw: sp
    };
}

export function updateUrlParams(obj) {
    const sp = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(obj)) {
        if (v === null || v === undefined || String(v).trim() === '') {
            sp.delete(k);
        } else {
            sp.set(k, String(v).trim());
        }
    }
    const qs = sp.toString();
    const newUrl = window.location.pathname + (qs ? '?' + qs : '');
    window.history.replaceState(null, '', newUrl);
}

/** Converte "MM/AAAA" ou "AAAA-MM" para "AAAA-MM". */
export function toYYYYMM(str) {
    if (!str) return '';
    const s = String(str).trim();
    if (/^\d{4}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})[\/\-](\d{4})$/);
    if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
    return '';
}

/** Converte "AAAA-MM" ou "MM/AAAA" para "MM/AAAA". */
export function toMMYYYY(str) {
    if (!str) return '';
    const s = String(str).trim();
    if (/^\d{2}\/\d{4}$/.test(s)) return s;
    const m1 = s.match(/^(\d{1,2})\/(\d{4})$/);
    if (m1) return `${m1[1].padStart(2, '0')}/${m1[2]}`;
    const m2 = s.match(/^(\d{4})-(\d{2})$/);
    if (m2) return `${m2[2]}/${m2[1]}`;
    return '';
}

export function hojeISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function hojeBR() {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const y = d.getFullYear();
    return `${day}/${m}/${y}`;
}

export function isoToBR(iso) {
    if (!iso || !iso.includes('-')) return iso || '';
    const [y, m, d] = iso.split('-');
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
}

export function brToISO(br) {
    if (!br || !br.includes('/')) return '';
    const [d, m, y] = br.split('/');
    if (!d || !m || !y) return '';
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

const MESES_MAP = {
    janeiro: '01', jan: '01',
    fevereiro: '02', fev: '02',
    marco: '03', mar: '03',
    abril: '04', abr: '04',
    maio: '05', mai: '05',
    junho: '06', jun: '06',
    julho: '07', jul: '07',
    agosto: '08', ago: '08',
    setembro: '09', set: '09',
    outubro: '10', out: '10',
    novembro: '11', nov: '11',
    dezembro: '12', dez: '12'
};

export const MESES_NOMES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

/** Normaliza texto de período ("Janeiro/26 ➔ Fevereiro/26") para "AAAA-MM" usando o 1º mês (padrão dashsaldo/saldodevirada). */
export function labelToChave(label, useLast = false) {
    if (!label) return '';
    const s = String(label).trim();
    if (/^\d{4}-\d{2}$/.test(s)) return s;
    if (/^\d{1,2}\/\d{4}$/.test(s)) return toYYYYMM(s);
    const partes = s.split(/[➔>]/).map(p => p.trim()).filter(Boolean);
    const alvo = useLast ? partes[partes.length - 1] : partes[0];
    if (!alvo) return '';
    const limpo = alvo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const m = limpo.match(/([a-z]+)\s*[\/\-]\s*(\d{2,4})/);
    if (!m) return '';
    const mm = MESES_MAP[m[1]];
    if (!mm) return '';
    const ano = m[2].length === 2 ? '20' + m[2] : m[2];
    return `${ano}-${mm}`;
}

export function formatCompetenciaLabel(yyyymm) {
    if (!yyyymm || !/^\d{4}-\d{2}$/.test(yyyymm)) return yyyymm || 'S/D';
    const [y, m] = yyyymm.split('-');
    const idx = parseInt(m, 10) - 1;
    return `${MESES_NOMES[idx] || m}/${y}`;
}

export function formatReferenceExtenso(ref) {
    if (!ref || !ref.includes('/')) return ref || 'Não informada';
    const [m, y] = ref.split('/');
    const idx = parseInt(m, 10) - 1;
    return `${MESES_NOMES[idx] || m}/${y}`;
}

export function normalizeChurchKey(str) {
    if (!str) return '';
    const s = String(str).trim();
    const m = s.match(/^(\d{1,4})\s*[-–—]\s*(.+)$/);
    if (m) {
        const cod = m[1].padStart(4, '0');
        const nome = m[2].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
        return `${cod} - ${nome}`;
    }
    return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
}

export function extractChurchCode(str) {
    if (!str) return '';
    const m = String(str).trim().match(/^(\d{1,4})/);
    return m ? m[1] : '';
}

export function matchChurchFilter(filterVal, codigo, nome, formatada) {
    if (!filterVal) return true;
    const f = String(filterVal).trim().toLowerCase();
    const fNoZero = f.replace(/^0+/, '');
    const c = String(codigo || '').trim().toLowerCase();
    const cNoZero = c.replace(/^0+/, '');
    const n = String(nome || '').toLowerCase();
    const fmt = String(formatada || '').toLowerCase();
    if (/^\d+$/.test(f)) {
        return c === f || (fNoZero && cNoZero === fNoZero) || fmt.startsWith(f + ' ') || fmt.startsWith(f + '-');
    }
    return fmt.includes(f) || n.includes(f) || c.includes(f);
}

/** 5º dia útil do mês atual (seg–sex, sem feriados) — idêntico a dashsaldo.html e pendenciasreg655.html */
export function quintoUtilDoMes(ano, mesZeroBased) {
    let uteis = 0;
    let dia = 0;
    while (uteis < 5) {
        dia++;
        const d = new Date(ano, mesZeroBased, dia);
        const dow = d.getDay();
        if (dow !== 0 && dow !== 6) uteis++;
    }
    return new Date(ano, mesZeroBased, dia);
}

export function calcLimitePendencias() {
    const hoje = new Date();
    const hojeDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    const prazo = quintoUtilDoMes(hoje.getFullYear(), hoje.getMonth());
    const d = hojeDia >= prazo
        ? new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)
        : new Date(hoje.getFullYear(), hoje.getMonth() - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getMesEmPrazo() {
    const hoje = new Date();
    const hojeDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    const prazo = quintoUtilDoMes(hoje.getFullYear(), hoje.getMonth());
    if (hojeDia <= prazo) {
        const d = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    return null;
}

/** Número por extenso em reais (compatível com recibos do painel) */
export function numeroPorExtenso(valor) {
    const v = Number(valor) || 0;
    if (v === 0) return 'zero reais';
    const unidades = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
    const especiais = ['dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
    const dezenas = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
    const centenas = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

    function grupo(n) {
        if (n === 0) return '';
        if (n === 100) return 'cem';
        const c = Math.floor(n / 100);
        const r = n % 100;
        const d = Math.floor(r / 10);
        const u = r % 10;
        const parts = [];
        if (c > 0) parts.push(centenas[c]);
        if (r >= 10 && r <= 19) {
            parts.push(especiais[r - 10]);
        } else {
            if (d > 0) parts.push(dezenas[d]);
            if (u > 0) parts.push(unidades[u]);
        }
        return parts.join(' e ');
    }

    const inteiro = Math.floor(Math.round(v * 100) / 100);
    const centavos = Math.round(v * 100) % 100;
    const parts = [];

    const milhoes = Math.floor(inteiro / 1000000);
    const milhares = Math.floor((inteiro % 1000000) / 1000);
    const resto = inteiro % 1000;

    if (milhoes > 0) parts.push(`${grupo(milhoes)} ${milhoes === 1 ? 'milhão' : 'milhões'}`);
    if (milhares > 0) parts.push(milhares === 1 ? 'mil' : `${grupo(milhares)} mil`);
    if (resto > 0) parts.push(grupo(resto));

    let texto = '';
    if (inteiro > 0) {
        texto = parts.join(resto > 0 && (resto < 100 || resto % 100 === 0) ? ' e ' : ', ');
        texto += inteiro === 1 ? ' real' : ' reais';
    }
    if (centavos > 0) {
        const cTxt = `${grupo(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`;
        texto = texto ? `${texto} e ${cTxt}` : cTxt;
    }
    return texto;
}

/** Atribui código sequencial em memória para recibos legados sem codigoRecibo (mesma regra de editarrecibos.html) */
export function calcularCodigosLegados(recibos) {
    const ordenados = [...recibos].sort((a, b) => {
        const ta = a.createdAt?.seconds || 0;
        const tb = b.createdAt?.seconds || 0;
        if (ta !== tb) return ta - tb;
        return String(a.dataHoraRegistro || a.dataEmissao || '').localeCompare(String(b.dataHoraRegistro || b.dataEmissao || ''));
    });
    const contadores = {};
    for (const r of ordenados) {
        if (r.codigoRecibo) continue;
        const cod = r.igrejaCodigo || extractChurchCode(r.igrejaFormatada) || '0000';
        let aa = '00', mm = '00';
        if (r.dataEmissao && r.dataEmissao.includes('/')) {
            const p = r.dataEmissao.split('/');
            if (p.length === 3) { mm = p[1].padStart(2, '0'); aa = p[2].slice(-2); }
        } else if (r.referenceDate && r.referenceDate.includes('/')) {
            const p = r.referenceDate.split('/');
            if (p.length === 2) { mm = p[0].padStart(2, '0'); aa = p[1].slice(-2); }
        }
        const key = `${cod}.${aa}${mm}`;
        contadores[key] = (contadores[key] || 0) + 1;
        r._codigoExibicao = `${key}.${String(contadores[key]).padStart(2, '0')}`;
    }
    return recibos;
}

export function getCodigoReciboExibicao(r) {
    return r.codigoRecibo || r._codigoExibicao || '';
}

// --- Autenticação e Permissões (Paridade 100% com js/auth.js e páginas de origem) ---

function waitForFirebaseAuth() {
    return new Promise((resolve) => {
        const unsub = onAuthStateChanged(auth, (user) => {
            unsub();
            resolve(user || null);
        }, () => {
            unsub();
            resolve(null);
        });
    });
}

async function fetchUsuarioFirestore(email) {
    const q = query(collection(db, 'usuarios'), where('email', '==', email));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return snap.docs[0].data();
}

async function loadLayoutGrupos() {
    try {
        const snap = await getDoc(doc(db, 'configuracoes', 'layout'));
        if (snap.exists() && Array.isArray(snap.data().grupos)) {
            const grupos = snap.data().grupos;
            try { localStorage.setItem('layout_cache', JSON.stringify(grupos)); } catch {}
            return grupos;
        }
    } catch {}
    try {
        return JSON.parse(localStorage.getItem('layout_cache') || 'null');
    } catch {
        return null;
    }
}

export function getUserMaxLevel(permissoes) {
    const perms = permissoes || [];
    let nivelStr = perms[0];
    if (nivelStr && !HIERARQUIA[nivelStr]) nivelStr = 'secretario';
    return Math.max(
        HIERARQUIA[nivelStr] || 0,
        ...perms.map(p => HIERARQUIA[p] || 0),
        0
    );
}

/**
 * Avalia acesso dinâmico em configuracoes/layout para o arquivo de ORIGEM (ex.: 'editarrecibos.html').
 * Retorna { found, permExigida, allowedByLayout }.
 */
export async function evaluateSourcePageLayoutAccess(sourcePage, permissoes) {
    const perms = permissoes || [];
    if (perms.includes('admin')) {
        return { found: true, permExigida: null, allowedByLayout: true };
    }
    if (!sourcePage) {
        return { found: false, permExigida: null, allowedByLayout: false };
    }
    const grupos = await loadLayoutGrupos();
    if (!Array.isArray(grupos)) {
        return { found: false, permExigida: null, allowedByLayout: false };
    }
    let itemEncontrado = null;
    for (const g of grupos) {
        for (const it of (g.itens || [])) {
            const file = (it.url || '').split('/').pop().split('?')[0];
            if (file && file === sourcePage) {
                itemEncontrado = it;
                break;
            }
        }
        if (itemEncontrado) break;
    }
    if (!itemEncontrado) {
        return { found: false, permExigida: null, allowedByLayout: false };
    }
    const permExigida = itemEncontrado.perm || null;
    if (!permExigida) {
        return { found: true, permExigida: null, allowedByLayout: true };
    }
    const nivelUsuario = getUserMaxLevel(perms);
    const nivelExigido = PERM_MIN_LEVEL[permExigida] || HIERARQUIA[permExigida] || 100;
    const allowed = perms.includes(permExigida) || nivelUsuario >= nivelExigido;
    return { found: true, permExigida, allowedByLayout: allowed };
}

/**
 * Verifica permissão exata da página de origem.
 * @param {Object} userInfo - { permissoes }
 * @param {string|null} sourcePage - nome do arquivo de origem (ex: 'editarrecibos.html')
 * @param {string[]|null} requiredPerms - lista de hasAnyPermission (null se a página só exige requireAuth)
 * @param {'standard'|'recibos_detalhados'} mode
 */
export async function checkSourcePageAccess(userInfo, sourcePage, requiredPerms = null, mode = 'standard') {
    const perms = userInfo.permissoes || [];

    if (mode === 'recibos_detalhados') {
        if (perms.includes('admin')) return true;
        const { found, permExigida } = await evaluateSourcePageLayoutAccess('recibos_detalhados.html', perms);
        const permFinal = found ? permExigida : 'admin';
        if (!permFinal) return true;
        const nivelExigido = PERM_MIN_LEVEL[permFinal] || HIERARQUIA[permFinal] || 100;
        const nivelUsuario = Math.max(...perms.map(p => HIERARQUIA[p] || 0), 0);
        return perms.includes(permFinal) || nivelUsuario >= nivelExigido;
    }

    // Páginas que exigem apenas requireAuth() (dashsaldo, recibosreg655, saldodeviradareg655)
    if (!requiredPerms || requiredPerms.length === 0) {
        return true;
    }

    // Páginas com hasAnyPermission([...]): segue exatamente js/auth.js
    const { allowedByLayout } = await evaluateSourcePageLayoutAccess(sourcePage, perms);
    if (allowedByLayout) return true;
    return requiredPerms.some(p => perms.includes(p));
}

function renderInlineLogin(container, message = '') {
    container.innerHTML = `
        <div class="login-box">
            <h1 style="margin-top:0;">Interface de IA — Região 655</h1>
            <p class="muted" style="margin-top:0;">Acesse com a mesma conta do Painel Admin (Firebase Auth).</p>
            ${message ? `<div class="alert alert-err">${escHtml(message)}</div>` : ''}
            <form id="muse-login-form">
                <div class="field" style="margin-bottom:8px;">
                    <label for="muse-email">E-mail</label>
                    <input id="muse-email" type="email" required autocomplete="username" placeholder="usuario@dominio.com.br">
                </div>
                <div class="field" style="margin-bottom:10px;">
                    <label for="muse-pass">Senha</label>
                    <input id="muse-pass" type="password" required autocomplete="current-password">
                </div>
                <button type="submit" class="btn-primary" id="muse-login-btn">Entrar</button>
                <div id="muse-login-err" class="alert alert-err hidden" style="margin-top:10px;"></div>
            </form>
        </div>
    `;
    const form = document.getElementById('muse-login-form');
    const errEl = document.getElementById('muse-login-err');
    const btn = document.getElementById('muse-login-btn');
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errEl.classList.add('hidden');
        btn.disabled = true;
        btn.textContent = 'Entrando...';
        try {
            const email = document.getElementById('muse-email').value.trim();
            const pass = document.getElementById('muse-pass').value;
            await signInWithEmailAndPassword(auth, email, pass);
            window.location.reload();
        } catch (err) {
            errEl.textContent = 'Falha no login: verifique e-mail e senha.';
            errEl.classList.remove('hidden');
            btn.disabled = false;
            btn.textContent = 'Entrar';
        }
    });
}

export function renderHeader(userInfo, currentHref) {
    const headerEl = document.getElementById('muse-header');
    if (!headerEl) return;

    const navHtml = MUSE_PAGES.map(p => {
        const cls = p.href === currentHref ? 'active' : '';
        return `<a href="${p.href}" class="${cls}">${escHtml(p.label)}</a>`;
    }).join('');

    headerEl.className = 'muse-header no-print';
    headerEl.innerHTML = `
        <div class="muse-header-top">
            <div class="muse-brand">Interface de IA — Painel Financeiro Região 655</div>
            <div class="muse-user">
                <span><strong>${escHtml(userInfo.nome || userInfo.email)}</strong> (${escHtml(userInfo.email)})</span>
                ${userInfo.igrejaNome ? `<span class="badge badge-info">Igreja: ${escHtml(userInfo.igrejaNome)}</span>` : ''}
                ${userInfo.isSimulation ? `<span class="badge badge-warn">Simulação</span>` : ''}
                <button type="button" id="muse-logout-btn" class="btn-sm">Sair</button>
            </div>
        </div>
        <nav class="muse-nav">${navHtml}</nav>
    `;

    document.getElementById('muse-logout-btn')?.addEventListener('click', async () => {
        await signOut(auth);
        localStorage.clear();
        window.location.reload();
    });
}

/**
 * Inicializa autenticação + permissões da tela.
 * Retorna `userInfo` se autorizado, ou `null` (já renderizando login inline ou aviso de acesso negado).
 */
export async function initMusePage({
    currentHref,
    sourcePage = null,
    requiredPerms = null,
    accessMode = 'standard'
}) {
    const root = document.getElementById('muse-app') || document.body;
    const firebaseUser = await waitForFirebaseAuth();

    if (!firebaseUser) {
        renderInlineLogin(root);
        return null;
    }

    const email = (firebaseUser.email || '').toLowerCase();
    const userData = await fetchUsuarioFirestore(email);

    if (!userData) {
        await signOut(auth);
        localStorage.clear();
        renderInlineLogin(root, 'Usuário autenticado, mas não encontrado na coleção "usuarios".');
        return null;
    }

    if (userData.status !== 'Ativo') {
        await signOut(auth);
        localStorage.clear();
        renderInlineLogin(root, 'Conta inativa. Contate a administração da Região 655.');
        return null;
    }

    let userInfo;
    const viewAs = localStorage.getItem('__view_as__');
    const viewAsBackup = localStorage.getItem('__view_as_backup__');
    if (viewAs && viewAsBackup && (userData.permissoes || []).includes('admin')) {
        userInfo = {
            email,
            nome: localStorage.getItem('userName') || '',
            permissoes: JSON.parse(localStorage.getItem('userPerms') || '[]'),
            igrejaNome: localStorage.getItem('userIgreja') || '',
            status: 'Ativo',
            rawData: userData,
            isSimulation: true
        };
    } else {
        const permissoes = userData.permissoes || [];
        const igrejaNome = userData.igrejaNome || '';
        const nome = userData.nome || '';
        localStorage.setItem('userEmail', email);
        localStorage.setItem('userName', nome);
        localStorage.setItem('userPerms', JSON.stringify(permissoes));
        localStorage.setItem('userIgreja', igrejaNome);
        userInfo = {
            email,
            nome,
            permissoes,
            igrejaNome,
            status: userData.status,
            rawData: userData,
            isSimulation: false
        };
    }

    renderHeader(userInfo, currentHref);

    const allowed = await checkSourcePageAccess(userInfo, sourcePage, requiredPerms, accessMode);
    if (!allowed) {
        const content = document.getElementById('muse-content') || root;
        content.innerHTML = `
            <div class="alert alert-err">
                <strong>Acesso restrito.</strong> Seu perfil não possui permissão para acessar esta tela
                (mesmas regras de <code>${escHtml(sourcePage || currentHref)}</code>).
            </div>
            <p><a href="muse-lite.html">Voltar para o início da Interface de IA</a></p>
        `;
        return null;
    }

    return userInfo;
}

/** Renderiza paginação simples */
export function renderPagination(container, { page, totalItems, pageSize, onChange }) {
    if (!container) return;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    if (totalItems === 0) {
        container.innerHTML = '<span class="muted">Nenhum registro encontrado.</span>';
        return;
    }
    const start = (page - 1) * pageSize + 1;
    const end = Math.min(page * pageSize, totalItems);
    container.innerHTML = `
        <span>Exibindo <strong>${start}–${end}</strong> de <strong>${totalItems}</strong> registros (página ${page} de ${totalPages})</span>
        <button type="button" class="btn-sm" id="pg-prev" ${page <= 1 ? 'disabled' : ''}>Anterior</button>
        <button type="button" class="btn-sm" id="pg-next" ${page >= totalPages ? 'disabled' : ''}>Próxima</button>
    `;
    container.querySelector('#pg-prev')?.addEventListener('click', () => onChange(page - 1));
    container.querySelector('#pg-next')?.addEventListener('click', () => onChange(page + 1));
}
