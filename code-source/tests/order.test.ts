// Ordre des chapitres et des pages : cas réels qui mélangeaient la lecture
import assert from 'node:assert/strict'
import { load } from './shim/minicheerio'

let failed = 0
async function check(name: string, fn: () => unknown): Promise<void> {
    try { await fn(); console.log(`✓ ${name}`) } catch (e) { failed++; console.log(`✗ ${name} : ${(e as Error).message.split('\n').slice(0, 12).join(' ')}`) }
}

async function main(): Promise<void> {
    ;(globalThis as any).App = new Proxy({}, { get: () => (i: any) => ({ ...i }) })
    const { orderPages, parseChapterInfo, sortNewestFirst, universalPages, universalPagesDeep } = await import('../src/TagFusion/Chapters')
    const { parseChapterNumber } = await import('../src/TagFusion/Utils')
    const { MadaraEngine } = await import('../src/TagFusion/Engines')
    const { TagFusion } = await import('../src/TagFusion/TagFusion')
    const url = 'https://a.test/x'
    const ch = (num: number, volume = 0, name = '') => ({ url: `https://a.test/${volume}/${num}/${name}`, name, num, volume, date: new Date(0) })
    const nums = (l: { num: number }[]) => l.map(c => c.num)

    // --- Pages ---
    await check('pages : formats mélangés (jpg/webp/png) remises dans l\'ordre', () =>
        assert.deepEqual(orderPages(['3.webp', '1.jpg', '2.png', '4.jpg'].map(x => 'https://i.test/g/' + x)), ['1.jpg', '2.png', '3.webp', '4.jpg'].map(x => 'https://i.test/g/' + x)))
    await check('pages : ordre alphabétique 1, 10, 11, 2 avec un numéro manquant', () =>
        assert.deepEqual(orderPages(['1', '10', '11', '2', '3', '4', '5', '6', '8', '9'].map(x => `https://i.test/g/${x}.jpg`)), ['1', '2', '3', '4', '5', '6', '8', '9', '10', '11'].map(x => `https://i.test/g/${x}.jpg`)))
    await check('pages : images découpées 1-1, 1-2, 10-1, 2-1', () =>
        assert.deepEqual(orderPages(['1-1', '1-2', '3-1', '2-1', '2-2'].map(x => `https://i.test/g/${x}.jpg`)), ['1-1', '1-2', '2-1', '2-2', '3-1'].map(x => `https://i.test/g/${x}.jpg`)))
    await check('pages : numéros sans rapport avec l\'ordre laissés tels quels', () => {
        const l = ['84213', '1207', '55310', '9921'].map(x => `https://i.test/g/${x}.jpg`)
        assert.deepEqual(orderPages(l), l)
        const h = ['a9f', 'b1c', 'a2d'].map(x => `https://i.test/g/${x}.jpg`)
        assert.deepEqual(orderPages(h), h)
    })
    await check('pages : une image par bloc, sans se faire piéger par un préchargement', () => {
        const html = '<html><head><link rel="preload" href="https://i.test/g/ccc.jpg"></head><body><div class="all">' + ['aaa', 'bbb', 'ccc', 'ddd'].map(x => `<div class="p"><img src="https://i.test/g/${x}.jpg"></div>`).join('') + '</div></body></html>'
        assert.deepEqual(universalPages(load(html) as any, html, url), ['aaa', 'bbb', 'ccc', 'ddd'].map(x => `https://i.test/g/${x}.jpg`))
    })
    await check('pages : numéro de page écrit par le site (Madara id="image-N")', () => {
        const html = '<div class="reading-content">' + [[2, 'zz'], [0, 'xx'], [1, 'yy']].map(([n, x]) => `<div class="page-break"><img id="image-${n}" src="https://i.test/g/${x}.jpg"></div>`).join('') + '</div>'
        assert.deepEqual(MadaraEngine.parsePages(load(html) as any, html, url), ['xx', 'yy', 'zz'].map(x => `https://i.test/g/${x}.jpg`))
    })
    await check('pages : chapitre ouvert au milieu (menu des pages)', async () => {
        const page = (n: number) => `<select>${[1, 2, 3].map(k => `<option value="/m/ch-1/${k}">${k}</option>`).join('')}</select><div><img src="https://i.test/g/${'xabc'[n]}.jpg"></div>`
        const f: any = { load, get: async (u: string) => page(Number(u.slice(-1))) }
        const u = 'https://a.test/m/ch-1/2'
        assert.deepEqual(await universalPagesDeep(f, load(page(2)) as any, page(2), u), ['a', 'b', 'c'].map(x => `https://i.test/g/${x}.jpg`))
    })

    // --- Numéros et volumes ---
    await check('volume : "Part 2" ou "Night 3" n\'est pas un tome', () => {
        assert.equal(parseChapterInfo('Chapter 12 Part 2', url).volume, 0)
        assert.equal(parseChapterInfo('Chapter 5: Night 3', url).volume, 0)
        assert.equal(parseChapterInfo('Vol.2 Ch.15 - Retour', url).volume, 2)
        assert.equal(parseChapterInfo('T3 Chapitre 4', url).volume, 3)
    })
    await check('numéro : le nom du manga dans l\'adresse ne remplace pas celui du chapitre', () => {
        assert.equal(parseChapterInfo('', 'https://a.test/manga/magic-2/chapter-5/').num, 5)
        assert.equal(parseChapterInfo('', 'https://a.test/comic/123/chapter-4').num, 4)
        assert.equal(parseChapterInfo('', 'https://a.test/manga/vitamin-c-2/chapter-7').num, 7)
        assert.equal(parseChapterInfo('', 'https://a.test/manga/x/c12').num, 12)
    })
    await check('numéro : "Step 5 - Chapter 12" et 12.5', () => {
        assert.equal(parseChapterNumber('Step 5 - Chapter 12', url), 12)
        assert.equal(parseChapterNumber('12.5', 'https://a.test/manga/x/chapter-12-5/'), 12.5)
    })

    // --- Chapitres ---
    await check('chapitres : raccourci "premier chapitre" en tête de liste', () =>
        assert.deepEqual(nums(sortNewestFirst([1, 5, 4, 3, 2].map(n => ch(n)))), [5, 4, 3, 2, 1]))
    await check('chapitres : pages de liste lues dans le désordre', () =>
        assert.deepEqual(nums(sortNewestFirst([9, 8, 7, 3, 2, 1, 6, 5, 4].map(n => ch(n)))), [9, 8, 7, 6, 5, 4, 3, 2, 1]))
    await check('chapitres : un bonus sans numéro suit son voisin', () =>
        assert.deepEqual(nums(sortNewestFirst([5, -1, 4, 2, 3, 1].map(n => ch(n)))), [5, -1, 4, 3, 2, 1]))
    await check('chapitres : numéros qui recommencent (saisons) : ordre du site gardé', () =>
        assert.deepEqual(nums(sortNewestFirst([1, 2, 3, 1, 2].map((n, i) => ch(n, 0, String(i))))), [2, 1, 3, 2, 1]))
    await check('chapitres : numéros qui recommencent à chaque tome : tri par tome', () =>
        assert.deepEqual(sortNewestFirst([ch(2, 1), ch(1, 1), ch(2, 2), ch(1, 2)]).map(c => `${c.volume}.${c.num}`), ['2.2', '2.1', '1.2', '1.1']))
    await check('chapitres : ordre donné explicitement à Paperback', () => {
        const src: any = new TagFusion({ load } as any)
        const out = src.toPaperbackChapters([ch(2, 0, 'a'), ch(1, 0, 'b'), ch(3, 0, 'c')], 'en')
        assert.deepEqual(out.map((c: any) => c.sortingIndex), [3, 2, 1])
    })
    if (failed) { console.log(`ÉCHEC : ${failed} cas`); process.exit(1) }
}
void main()
