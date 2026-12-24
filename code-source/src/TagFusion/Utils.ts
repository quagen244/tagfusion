// Fonctions pures (aucun appel réseau, aucune dépendance à Paperback) : faciles à tester.

/** Normalise une URL de site saisie par l'utilisateur : "Site.com/" -> "https://site.com" */
export function normalizeBaseUrl(input: string): string | null {
    let s = input.trim()
    if (s === '') return null
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s
    const m = /^(https?):\/\/([^/?#\s]+)/i.exec(s)
    if (!m || !m[2] || !m[2].includes('.')) return null
    return `${(m[1] ?? 'https').toLowerCase()}://${m[2].toLowerCase()}`
}

/** Identifiant court d'un site : son nom d'hôte sans "www." */
export function siteIdOf(baseUrl: string): string {
    const m = /^https?:\/\/([^/?#]+)/i.exec(baseUrl)
    return (m?.[1] ?? baseUrl).toLowerCase().replace(/^www\./, '')
}

/** Découpe la liste de sites saisie (virgules, espaces, retours à la ligne) */
export function parseSiteList(input: string): string[] {
    const out: string[] = []
    for (const part of input.split(/[\s,;]+/)) {
        const base = normalizeBaseUrl(part)
        if (base && !out.includes(base)) out.push(base)
    }
    return out
}

/** Rend une URL absolue par rapport à une base */
export function absoluteUrl(href: string | undefined, base: string): string | null {
    if (!href) return null
    const h = href.trim()
    if (h === '' || h.startsWith('#') || /^(javascript|mailto|data):/i.test(h)) return null
    if (/^https?:\/\//i.test(h)) return h
    if (h.startsWith('//')) return 'https:' + h
    const origin = (/^https?:\/\/[^/]+/i.exec(base) ?? [base])[0]
    if (h.startsWith('/')) return origin + h
    const dir = base.replace(/[?#].*$/, '').replace(/[^/]*$/, '')
    return (dir.endsWith('/') ? dir : dir + '/') + h
}

/** Hôte d'une URL, sans www. */
export function hostOf(url: string): string {
    return siteIdOf(url)
}

/** Chemin + requête d'une URL (ce qu'on stocke dans les IDs) */
export function pathOf(url: string): string {
    const m = /^https?:\/\/[^/]+(\/[^#]*)?/i.exec(url)
    return m?.[1] ?? '/'
}

// --- IDs Paperback -----------------------------------------------------------
// Paperback utilise les IDs comme clés internes (base de données, téléchargements) :
// on les garde limités à [A-Za-z0-9._-], sans "/", ":" ni espaces.

/** Encode n'importe quel texte avec seulement A-Z a-z 0-9 . - _ (réversible) */
export function safeEncode(s: string): string {
    return encodeURIComponent(s)
        .replace(/[!'()*~_]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
        .replace(/%/g, '_')
}

export function safeDecode(s: string): string {
    return decodeURIComponent(s.replace(/_/g, '%'))
}

/** decodeURIComponent qui ne plante jamais (une adresse avec un "%" mal formé lève une erreur sinon) */
export function tryDecodeURI(s: string): string {
    try { return decodeURIComponent(s) } catch { return s }
}

const ID_SEP = '\n'

export function encodeMangaId(siteId: string, url: string): string {
    return safeEncode(siteId + ID_SEP + pathOf(url))
}

export function decodeMangaId(mangaId: string): { siteId: string, path: string } {
    // Ancien format des toutes premières versions : "site.com::/manga/x/"
    const legacy = mangaId.indexOf('::')
    if (legacy > 0) return { siteId: mangaId.slice(0, legacy), path: mangaId.slice(legacy + 2) || '/' }
    let raw = ''
    try { raw = safeDecode(mangaId) } catch { raw = '' }
    const i = raw.indexOf(ID_SEP)
    if (i < 0) throw new Error(`ID de manga illisible : ${mangaId.slice(0, 60)}`)
    return { siteId: raw.slice(0, i), path: raw.slice(i + ID_SEP.length) || '/' }
}

export function encodeChapterId(url: string): string {
    return safeEncode(pathOf(url))
}

export function decodeChapterId(chapterId: string): string {
    // Ancien format : le chemin tel quel ("/manga/x/chapter-1/")
    if (chapterId.startsWith('/')) return chapterId
    if (/^https?:\/\//i.test(chapterId)) return pathOf(chapterId)
    try {
        const p = safeDecode(chapterId)
        return p.startsWith('/') ? p : '/' + p
    } catch {
        return '/' + chapterId
    }
}

/** ID de tag pour Paperback : "tag_sci-fi" <-> clé "sci fi" */
export function tagIdOf(key: string): string {
    return 'tag_' + key.replace(/ /g, '-')
}

export function keyOfTagId(id: string): string | null {
    return id.startsWith('tag_') ? id.slice(4).replace(/-/g, ' ') : null
}

export function siteTagIdOf(siteId: string): string {
    return 'site_' + safeEncode(siteId)
}

export function siteOfTagId(id: string): string | null {
    return id.startsWith('site_') ? safeDecode(id.slice(5)) : null
}

/** Date toujours valide (une date invalide peut faire planter l'app) */
export function safeDate(d: Date | undefined, now: number = Date.now()): Date {
    return d instanceof Date && !isNaN(d.getTime()) ? d : new Date(now)
}

/** Image de secours quand un site n'en fournit pas (une image vide peut faire planter l'app) */
export const FALLBACK_IMAGE = 'https://quagen244.github.io/tagfusion/TagFusion/includes/icon.png'

/**
 * URL toujours valide pour iOS : absolue, en http(s), sans espaces ni caractères interdits.
 * Une URL mal formée peut faire planter l'affichage natif de Paperback.
 */
export function safeUrl(u: string | undefined, fallback = FALLBACK_IMAGE): string {
    let s = (u ?? '').trim()
    if (s.startsWith('//')) s = 'https:' + s
    if (!/^https?:\/\/[^/\s]+/i.test(s)) return fallback
    s = s.replace(/[^\x21-\x7E]|["<>\\^`{|}]/g, c => encodeURIComponent(c))
    // Pas de double encodage du "%" déjà présent, mais un "%" isolé est invalide
    s = s.replace(/%(?![0-9A-Fa-f]{2})/g, '%25')
    return s
}

/** Nombre toujours valide */
export function safeNumber(n: number, fallback = 0): number {
    return typeof n === 'number' && isFinite(n) ? n : fallback
}

// --- Tags ----------------------------------------------------------------------

/** Synonymes intégrés : forme normalisée -> clé unifiée */
export const BUILTIN_SYNONYMS: Record<string, string> = {
    'romantic': 'romance',
    'romance comedy': 'romcom',
    'romantic comedy': 'romcom',
    'rom com': 'romcom',
    'scifi': 'sci fi',
    'science fiction': 'sci fi',
    'sf': 'sci fi',
    'slice of life': 'slice of life',
    'sol': 'slice of life',
    'tranche de vie': 'slice of life',
    'school': 'school life',
    'school life': 'school life',
    'vie scolaire': 'school life',
    'martial art': 'martial arts',
    'arts martiaux': 'martial arts',
    'super power': 'superpower',
    'super powers': 'superpower',
    'superpowers': 'superpower',
    'supernatural power': 'superpower',
    'reincarnated': 'reincarnation',
    'reincarnate': 'reincarnation',
    'reincarnation': 'reincarnation',
    'regression': 'regression',
    'time travel': 'time travel',
    'time travels': 'time travel',
    'boys love': 'boys love',
    'bl': 'boys love',
    'girls love': 'girls love',
    'gl': 'girls love',
    'shoujo ai': 'shoujo ai',
    'shounen ai': 'shounen ai',
    'shonen': 'shounen',
    'shoujo': 'shoujo',
    'shojo': 'shoujo',
    'seinen': 'seinen',
    'josei': 'josei',
    'isekai': 'isekai',
    'harem': 'harem',
    'reverse harem': 'reverse harem',
    'action': 'action',
    'adventure': 'adventure',
    'aventure': 'adventure',
    'comedy': 'comedy',
    'comedie': 'comedy',
    'humour': 'comedy',
    'humor': 'comedy',
    'drama': 'drama',
    'drame': 'drama',
    'fantasy': 'fantasy',
    'fantastique': 'fantasy',
    'fantaisie': 'fantasy',
    'horror': 'horror',
    'horreur': 'horror',
    'mystery': 'mystery',
    'mystere': 'mystery',
    'psychological': 'psychological',
    'psychologique': 'psychological',
    'sports': 'sports',
    'sport': 'sports',
    'tragedy': 'tragedy',
    'tragedie': 'tragedy',
    'historical': 'historical',
    'historique': 'historical',
    'history': 'historical',
    'magic': 'magic',
    'magie': 'magic',
    'mecha': 'mecha',
    'military': 'military',
    'militaire': 'military',
    'music': 'music',
    'musique': 'music',
    'cooking': 'cooking',
    'cuisine': 'cooking',
    'game': 'game',
    'games': 'game',
    'gaming': 'game',
    'video games': 'video game',
    'video game': 'video game',
    'webtoons': 'webtoon',
    'webtoon': 'webtoon',
    'manhwas': 'manhwa',
    'manhuas': 'manhua',
    'mangas': 'manga',
    'full color': 'full color',
    'full colour': 'full color',
    'colored': 'full color',
    'coloured': 'full color',
    'gender bender': 'gender bender',
    'genderswap': 'gender bender',
    'gender swap': 'gender bender',
    'demon': 'demons',
    'demons': 'demons',
    'monster': 'monsters',
    'monsters': 'monsters',
    'vampire': 'vampires',
    'vampires': 'vampires',
    'zombie': 'zombies',
    'zombies': 'zombies',
    'ghost': 'ghosts',
    'ghosts': 'ghosts',
    'survival': 'survival',
    'thriller': 'thriller',
    'crime': 'crime',
    'murim': 'murim',
    'wuxia': 'wuxia',
    'xianxia': 'xianxia',
    'cultivation': 'cultivation',
    'villainess': 'villainess',
    'office workers': 'office workers',
    'office': 'office workers',
    'workplace': 'office workers',
    'delinquent': 'delinquents',
    'delinquents': 'delinquents'
}

/** Mots qui ne sont pas de vrais tags (liens de navigation aspirés par erreur) */
const JUNK_TAGS = new Set([
    'all', 'tous', 'toutes', 'more', 'plus', 'see all', 'view all', 'voir tout', 'home', 'accueil',
    'next', 'previous', 'prev', 'suivant', 'precedent', 'page', 'genres', 'genre', 'tags', 'tag',
    'categories', 'category', 'menu', 'search', 'recherche', 'latest', 'popular', 'new', 'hot',
    // restes de navigation ou de boutons aspirés avec les tags
    'more pages', 'show more', 'see more', 'load more', 'read more', 'show all', 'showing', 'show less',
    'previous page', 'next page', 'first', 'last', 'top', 'back', 'retour', 'random', 'aleatoire',
    'login', 'log in', 'register', 'sign in', 'sign up', 'connexion', 'inscription', 'upload', 'contact',
    'dmca', 'privacy', 'terms', 'faq', 'discord', 'twitter', 'facebook', 'reddit', 'patreon', 'rss',
    'bookmark', 'bookmarks', 'favorites', 'favoris', 'history', 'historique', 'settings', 'download', 'telecharger',
    // boutons et menus des fiches (E-Hentai, nhentai, lecteurs…) qui n'ont rien d'un tag
    'cancel', 'annuler', 'help', 'aide', 'close', 'fermer', 'ok', 'submit', 'valider', 'save', 'delete', 'edit', 'report',
    'share', 'partager', 'copy', 'copier', 'open', 'open in new tab', 'open in a new tab', 'new tab', 'ouvrir', 'ouvrir dans un nouvel onglet',
    'vote up', 'vote down', 'withdraw vote', 'show tagged galleries', 'show tag definition', 'add new tag', 'add tag', 'tag suggestions',
    'comment', 'comments', 'commentaires', 'reply', 'like', 'dislike', 'follow', 'subscribe', 'torrent', 'torrents', 'archive download',
    'read online', 'read now', 'start reading', 'lire', 'expand', 'collapse', 'loading', 'none', 'unknown', 'info', 'about',
    'tier list', 'blacklist', 'add to list', 'add to favorites', 'report gallery', 'petition to expunge', 'petition to rename'
])

/** Phrases d'interface (« Show this gallery's tags », « Click here to… ») : jamais des tags */
const UI_PHRASE = /\b(?:click here|gallery s|gallerys|galleries tags|tags of|this gallery|this manga|ce manga|cette galerie)\b/

/** Vrais tags qui commencent par un chiffre (gardés sur les fiches ; tous les autres sont des restes de pages) */
const KEEP_NON_ALPHA = new Set(['2d', '3d', '4 koma', '18 plus'])

/** "Sci-Fi ", "sci‑fi", "Science Fiction" -> "sci fi" (forme comparable) */
/** Mots qui accompagnent parfois le nombre d'œuvres : "Romance (1 234 mangas)" */
const COUNT_WORDS = '(?:mangas?|manhwas?|manhuas?|webtoons?|titres?|titles?|series|séries|works?|oeuvres?|œuvres?|comics?|books?|livres?|entries|résultats?|results?)'
/** Un nombre d'œuvres : 1234, 1 234, 1,234, 1.234, 12.5k, 3K, 1M */
const COUNT = '\\d[\\d\\s.,  ]*[kKmM]?'

/**
 * Enlève le nombre d'œuvres que certains sites collent aux tags, sans abîmer le nom :
 *   "Romance (1 234)" "Romance [56]" "Romance · 120" "Romance - 12.5k" "Romance 1,234"
 *   "Romance1234" "(345) Romance" "12 · Romance" "Romance (89 mangas)"  ->  "Romance"
 * Les vrais noms avec des chiffres restent intacts : "R-18", "18+", "4-Koma", "Sci-Fi".
 */
export function cleanTagLabel(raw: string): string {
    let s = raw.replace(/[\s  ]+/g, ' ').trim()
    s = s.replace(/^[#•·|]+\s*/, '').trim()
    // Noms protégés : contenus "R-18", "R18", "18+"
    if (/^(r[\s-]?\d{2}|\d{2}\s*\+)$/i.test(s)) return s
    // Nombre en tête : "(345) Romance", "[12] Romance", "12 · Romance"
    s = s.replace(new RegExp(`^[([{]\\s*${COUNT}\\s*\\+?\\s*${COUNT_WORDS}?\\s*[)\\]}]\\s*`, 'i'), '')
        .replace(new RegExp(`^${COUNT}\\s+[·•|:–—-]\\s+`, 'i'), '')
    // Nombre en fin (deux passes pour "Romance (12) · 3")
    for (let i = 0; i < 2; i++) {
        s = s.replace(new RegExp(`\\s*[([{]\\s*${COUNT}\\s*\\+?\\s*${COUNT_WORDS}?\\s*[)\\]}]\\s*$`, 'i'), '')
            .replace(new RegExp(`\\s+[·•|:–—-]\\s*${COUNT}\\s*\\+?\\s*${COUNT_WORDS}?\\s*$`, 'i'), '')
            .replace(new RegExp(`\\s*[·•|:–—-]\\s*${COUNT}\\s*\\+?\\s*${COUNT_WORDS}\\s*$`, 'i'), '')
            .replace(new RegExp(`([^\\d\\s+-])\\s*${COUNT}\\s*${COUNT_WORDS}?\\s*$`, 'i'), '$1')
            .trim()
    }
    // Guillemets, parenthèses ou crochets autour du nom : « (Shoujo) », "Isekai" -> Shoujo, Isekai
    return s.replace(/[,;:|•·]+$/, '').trim()
        .replace(/^[\s([{«"'“‘<]+/, '').replace(/[\s)\]}»"”’>]+$/, '').trim()
}

export function normalizeTagText(label: string): string {
    return label
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/['’`]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .replace(/\s+/g, ' ')
}

/**
 * Clé unifiée d'un tag. `custom` = fusions de l'utilisateur ("love=romance").
 * Retourne null si ce n'est pas un vrai tag.
 */
/** Mémoire des clés déjà calculées (les mêmes libellés reviennent des milliers de fois dans l'index) */
const BASE_KEYS = new Map<string, string | null>()

function baseTagKey(label: string): string | null {
    const known = BASE_KEYS.get(label)
    if (known !== undefined) return known
    const cleaned = cleanTagLabel(label)
    // "18+" garde un sens (contenu adulte) : on lui donne une clé lisible
    const adult = /^(\d{2})\s*\+$/.exec(cleaned)
    let k: string | null = adult ? `${adult[1]} plus` : normalizeTagText(cleaned)
    if (k === '' || k.length > 40 || /^\d+$/.test(k) || JUNK_TAGS.has(k)) k = null
    else if (k.split(' ').length >= 3 && UI_PHRASE.test(k)) k = null
    // Un tag commence par une lettre (« +22 more pages », « 1 », « » Prev » ne sont pas des tags)
    else if (!/^[a-z]/.test(k) && !KEEP_NON_ALPHA.has(k)) k = null
    if (BASE_KEYS.size > 20000) BASE_KEYS.clear()
    BASE_KEYS.set(label, k)
    return k
}

export function tagKey(label: string, custom?: Record<string, string>): string | null {
    const k = baseTagKey(label)
    if (k === null) return null
    // Les fusions de l'utilisateur passent en premier, puis les synonymes intégrés
    // (hasOwnProperty : un tag nommé « constructor » ou « toString » ne doit pas tomber sur une fonction)
    return (custom && hasOwn(custom, k) ? custom[k] : undefined) ?? (hasOwn(BUILTIN_SYNONYMS, k) ? BUILTIN_SYNONYMS[k] : undefined) ?? k
}

function hasOwn(o: object, k: string): boolean {
    return Object.prototype.hasOwnProperty.call(o, k)
}

/** Parse "love=romance; bl = boys love" en dictionnaire normalisé */
export function parseCustomMerges(input: string): Record<string, string> {
    const out: Record<string, string> = {}
    for (const pair of input.split(/[;\n]+/)) {
        const [a, b] = pair.split('=')
        if (a === undefined || b === undefined) continue
        const from = normalizeTagText(a)
        const to = normalizeTagText(b)
        if (from && to && from !== to) out[from] = to
    }
    return out
}

/** Joli libellé à partir d'une clé : "sci fi" -> "Sci Fi" */
export function prettyLabel(key: string): string {
    return key.replace(/\b[a-z]/g, c => c.toUpperCase())
}

/** Titre comparable pour retirer les doublons entre sites */
export function titleKey(title: string): string {
    return normalizeTagText(title).replace(/\b(the|a|an|le|la|les)\b/g, '').replace(/\s+/g, '')
}

// --- Détection de liens de tags (mode universel) ------------------------------

const TAG_PATH_RE = /\/(manga-genres?|manga-tags?|genres?|tags?|categor(?:y|ies)|themes?|tag-manga|genero|generos|kategori|genre-manga)\/([^/?#]+)\/?/i
const TAG_QUERY_RE = /[?&](genres?|tags?|category|cat|genre\[\])=([^&#]+)/i
/** Tag sous forme de lien de recherche : "/search?p=1&q=ahegao", "/?q=tag:%22x%22", "/search/?s=x" */
const TAG_SEARCH_RE = /^\/(?:search|browse|find|recherche)?\/?\?(?:[^#]*&)?(?:q|s|query|keyword|k|search|tag)=([^&#]{1,80})/i

/** Est-ce qu'un lien ressemble à une page "tous les mangas du tag X" ? */
export function looksLikeTagUrl(url: string): boolean {
    const path = pathOf(url)
    if (/\/(page)\/\d+/i.test(path) && !TAG_PATH_RE.test(path)) return false
    return TAG_PATH_RE.test(path) || TAG_QUERY_RE.test(path) || TAG_SEARCH_RE.test(path)
}

// "/c12", "/ch-3", "/ep4" seulement s'ils sont suivis d'une fin de segment : "/manga/c1m1/" reste un manga
const CHAPTER_RE = /(chapter|chapitre|chap|capitulo|episode|\/ch[-_]?\d+(?:[/.?#-]|$)|\/ep[-_]?\d+(?:[/.?#-]|$)|-ch-\d|\/c\d+(?:[/.?#]|$)|\/read\/)/i
const MANGA_PATH_RE = /\/(manga|mangas|manhwa|manhua|comic|comics|series|serie|title|titles|webtoon|webtoons|book|books|novel|oeuvre|obra|komik)\/[^/?#]+|\/(?:g|gallery|galleries|view|a|album|albums|doujin|doujins|hentai)\/\d+(?:\/[^/?#]*)?\/?(?:[?#]|$)/i

export function looksLikeChapterUrl(url: string): boolean {
    return CHAPTER_RE.test(pathOf(url))
}

export function looksLikeMangaUrl(url: string): boolean {
    const p = pathOf(url)
    return MANGA_PATH_RE.test(p) && !CHAPTER_RE.test(p) && !looksLikeTagUrl(url)
}

/** URL de la page n d'un listing (page 1 = URL d'origine) */
export function pagedUrl(url: string, page: number): string {
    if (page <= 1) return url
    const [beforeHash] = url.split('#')
    const base = beforeHash ?? url
    if (/[?&]page=\d+/.test(base)) return base.replace(/([?&]page=)\d+/, `$1${page}`)
    if (base.includes('?')) return `${base}&page=${page}`
    if (/\/page\/\d+\/?$/.test(base)) return base.replace(/\/page\/\d+\/?$/, `/page/${page}/`)
    return base.replace(/\/?$/, `/page/${page}/`)
}

// --- Chapitres -----------------------------------------------------------------

/** Numéro de chapitre depuis un texte ou une URL. -1 si introuvable. */
export function parseChapterNumber(text: string, url = ''): number {
    // Le texte n'est qu'un numéro (« 12.5 ») : c'est lui (l'adresse « chapter-12-5 » donnerait 12)
    if (/^\s*\d+(?:[.,]\d+)?\s*$/.test(text)) return Number(text.trim().replace(',', '.'))
    // Mot entier seulement : « Step 5 - Chapter 12 » est le chapitre 12, pas « ep 5 »
    const labelled = /(?:^|[^a-zà-ÿ])(?:chapter|chapitre|chap|ch|capitulo|cap|episode|ep|#)\s*[.:\-#]?\s*(\d+(?:[.,]\d+)?)/i
    for (const s of [text, tryDecodeURI(pathOf(url || '/')).replace(/[-_/]/g, ' ')]) {
        const m = labelled.exec(s)
        if (m?.[1]) return Number(m[1].replace(',', '.'))
    }
    const any = /(\d+(?:[.,]\d+)?)/.exec(text)
    if (any?.[1]) return Number(any[1].replace(',', '.'))
    const fromUrl = /(\d+(?:[.-]\d+)?)\/?$/.exec(pathOf(url || '/'))
    if (fromUrl?.[1]) return Number(fromUrl[1].replace('-', '.'))
    return -1
}

/** "3 days ago", "il y a 2 heures", "October 3, 2024", "03/10/2024" -> Date */
export function parseDate(text: string, now: number = Date.now()): Date {
    const s = text.trim().toLowerCase()
    if (s === '') return new Date(now)
    const rel = /(\d+|an?|un|une)\s*(sec|second|min|minute|hour|heure|hr|day|jour|week|semaine|month|mois|year|an|année|annee)/i.exec(s)
    if (rel && /(ago|il y a|hace|atrás|before)/i.test(s)) {
        const n = /^\d+$/.test(rel[1] ?? '') ? Number(rel[1]) : 1
        const unit = (rel[2] ?? '').toLowerCase()
        const ms = unit.startsWith('sec') ? 1e3
            : unit.startsWith('min') ? 6e4
                : (unit.startsWith('hour') || unit.startsWith('heure') || unit === 'hr') ? 36e5
                    : (unit.startsWith('day') || unit.startsWith('jour')) ? 864e5
                        : (unit.startsWith('week') || unit.startsWith('semaine')) ? 6048e5
                            : (unit.startsWith('month') || unit === 'mois') ? 2592e6
                                : 31536e6
        return new Date(now - n * ms)
    }
    if (/(today|aujourd|just now|à l'instant)/.test(s)) return new Date(now)
    if (/(yesterday|hier)/.test(s)) return new Date(now - 864e5)
    const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s)
    if (dmy) return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]))
    const parsed = Date.parse(text.trim())
    return isNaN(parsed) ? new Date(now) : new Date(parsed)
}

/** Meilleure URL d'image d'un <img> (lazy-loading compris) */
export function pickImageSrc(attrs: Record<string, string | undefined>): string | undefined {
    const order = ['data-src', 'data-lazy-src', 'data-original', 'data-cfsrc', 'data-url', 'src']
    for (const a of order) {
        const v = attrs[a]?.trim()
        if (v && !v.startsWith('data:')) return v
    }
    const srcset = attrs['data-srcset'] ?? attrs['srcset']
    if (srcset) {
        const last = srcset.split(',').map(x => x.trim().split(/\s+/)[0]).filter(Boolean).pop()
        if (last) return last
    }
    return undefined
}

/** Fusionne plusieurs listes en alternant (site A, site B, site A...) */
export function interleave<T>(lists: T[][]): T[] {
    const out: T[] = []
    const max = Math.max(0, ...lists.map(l => l.length))
    for (let i = 0; i < max; i++) {
        for (const l of lists) {
            const item = l[i]
            if (item !== undefined) out.push(item)
        }
    }
    return out
}

/** Exécute des tâches avec un nombre limité en parallèle */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
    const results: R[] = new Array(items.length)
    let next = 0
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (next < items.length) {
            const i = next++
            results[i] = await fn(items[i] as T)
        }
    })
    await Promise.all(workers)
    return results
}

// --- Import depuis des dépôts d'extensions Paperback --------------------------

/** "https://x.github.io/repo/0.8/" ou ".../versioning.json" -> URL du versioning.json */
export function repoVersioningUrl(repo: string): string | null {
    let s = repo.trim()
    if (s === '') return null
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s
    if (!/^https?:\/\/[^/\s]+\.[^/\s]+/i.test(s)) return null
    s = s.replace(/[?#].*$/, '').replace(/\/versioning\.json$/i, '').replace(/\/+$/, '')
    return `${s}/versioning.json`
}

export function parseRepoList(input: string): string[] {
    const out: string[] = []
    for (const part of input.split(/[\s,;]+/)) {
        const v = repoVersioningUrl(part)
        if (v && !out.includes(v)) out.push(v)
    }
    return out
}

/** Hôtes qui ne sont pas des sites de lecture (pages de projet, hébergeurs de dépôts...) */
const NOT_READING_SITES = /(^|\.)(paperback\.moe|github\.io|github\.com|gitlab\.com|netlify\.app|vercel\.app|example\.com|localhost)$/i

/** Adresses des sites listés dans un versioning.json de dépôt Paperback */
export function sitesFromVersioning(json: unknown): string[] {
    const sources = (json && typeof json === 'object' && Array.isArray((json as { sources?: unknown }).sources))
        ? (json as { sources: unknown[] }).sources : []
    const out: string[] = []
    for (const src of sources) {
        if (!src || typeof src !== 'object') continue
        const url = (src as { websiteBaseURL?: unknown }).websiteBaseURL
        if (typeof url !== 'string') continue
        const base = normalizeBaseUrl(url)
        if (!base || NOT_READING_SITES.test(siteIdOf(base)) || out.includes(base)) continue
        out.push(base)
    }
    return out
}

// --- Recherche multi-tags par le moteur de recherche du site --------------------

/** Paramètres de recherche dont la valeur accepte plusieurs termes séparés par des espaces */
const COMBO_PARAMS = new Set(['q', 's', 'query', 'keyword', 'keywords', 'k', 'search', 'f_search'])

function splitQuery(url: string): { head: string, params: [string, string][] } {
    const noHash = url.split('#')[0] ?? url
    const i = noHash.indexOf('?')
    if (i < 0) return { head: noHash, params: [] }
    const params: [string, string][] = []
    for (const part of noHash.slice(i + 1).split('&')) {
        if (!part) continue
        const eq = part.indexOf('=')
        params.push(eq < 0 ? [part, ''] : [part.slice(0, eq), part.slice(eq + 1)])
    }
    return { head: noHash.slice(0, i), params }
}

const decodeParam = (v: string): string => tryDecodeURI(v.replace(/\+/g, ' ')).trim()

/**
 * Adresse de recherche du site qui demande TOUS ces tags à la fois, quand leurs liens le permettent :
 *  - liens de recherche ("/?q=tag:%22a%22", "/search?q=a") : même page, termes réunis dans la même recherche ;
 *  - liens à espace de noms ("/tag/female:big+breasts", type E-Hentai) : recherche "female:"big breasts$" ...".
 * Ce n'est qu'un point de départ : les résultats sont vérifiés (et la méthode abandonnée si le site l'ignore).
 * Retourne null si les liens ne s'y prêtent pas.
 */
export function searchComboUrl(tagUrls: string[]): string | null {
    if (tagUrls.length < 2) return null
    const origin = (u: string): string => (/^https?:\/\/[^/]+/i.exec(u) ?? [''])[0]
    const o = origin(tagUrls[0] as string)
    if (!o || !tagUrls.every(u => origin(u).toLowerCase() === o.toLowerCase())) return null

    // 1. Liens de recherche : même chemin, même paramètre de recherche
    const parsed = tagUrls.map(splitQuery)
    const head = (parsed[0] as { head: string }).head.replace(/\/+$/, '')
    if (parsed.every(p => p.head.replace(/\/+$/, '') === head)) {
        const name = (parsed[0] as { params: [string, string][] }).params.map(([k]) => k).find(k => COMBO_PARAMS.has(k.toLowerCase()))
        if (name) {
            const terms: string[] = []
            for (const p of parsed) {
                const v = p.params.find(([k]) => k === name)
                const term = v ? decodeParam(v[1]) : ''
                if (!term) return null
                if (!terms.includes(term)) terms.push(term)
            }
            const rest = (parsed[0] as { params: [string, string][] }).params
                .filter(([k]) => k !== name)
                .map(([k, v]) => `${k}=${v}`)
            const query = [`${name}=${encodeURIComponent(terms.join(' '))}`, ...rest].join('&')
            return `${(parsed[0] as { head: string }).head}?${query}`
        }
    }

    // 2. Liens "/tag/espace:valeur" (E-Hentai et ses copies)
    const terms: string[] = []
    for (const u of tagUrls) {
        const m = /^https?:\/\/[^/]+\/tags?\/([a-z]+):([^/?#]+)\/?(?:[?#]|$)/i.exec(u)
        if (!m) return null
        const value = decodeParam(m[2] as string).replace(/["$]/g, '')
        if (!value) return null
        const term = `${(m[1] as string).toLowerCase()}:"${value}$"`
        if (!terms.includes(term)) terms.push(term)
    }
    return `${o}/?f_search=${encodeURIComponent(terms.join(' '))}`
}
