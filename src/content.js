/**
 * サイト紹介コンテンツ定義
 * 文章や項目の追加・変更はこのファイルを編集するだけで反映されます。
 */

export const SITE_META = {
  title: 'About me — kato-y-0',
  brandMark: '✳',
  locationTag: 'TOKYO // RAINY CROSSING',
  footerNote: '好きなものは、更新中。',
};

export const SECTIONS = [
  {
    id: 'about',
    index: '01',
    navLabel: 'About me',
    navSub: 'PROFILE',
    accent: '#4de8ff',
    accentRgb: '77, 232, 255',
    heading: 'About me',
    lead: 'ゲームと、まだ見ぬテクノロジー。好きなものと気になるものを集めた、小さなパーソナルサイト。',
    paragraphs: [
      '1998年生まれ、埼玉県出身。',
      'ゲームと、新しいテクノロジーが好き。',
      '気づけば、無限YouTube Shorts。',
      'ここには、好きなゲームや、これから試してみたいものを集めています。',
    ],
    tags: ['# ゲーム', '# AI', '# 新しいもの'],
  },
  {
    id: 'games',
    index: '02',
    navLabel: 'ゲーム',
    navSub: 'FAVORITE GAMES',
    accent: '#ff4fd8',
    accentRgb: '255, 79, 216',
    heading: 'ゲーム',
    lead: 'インクを塗ったり、冒険したり、牌を並べたり。好きなゲーム、4つ。',
    items: [
      {
        num: '01',
        title: 'Splatoon',
        sub: '色で陣地を広げる、あの世界。',
      },
      {
        num: '02',
        title: 'Apex Legends',
        sub: 'チームで挑む、バトルロイヤル。',
      },
      {
        num: '03',
        title: 'ポケモン',
        sub: '出会って、育てて、一緒に冒険。',
      },
      {
        num: '04',
        title: '雀魂',
        ruby: 'じゃんたま',
        sub: 'テンパイ即リー。迷ったら、前へ。',
      },
    ],
  },
  {
    id: 'wishlist',
    index: '03',
    navLabel: '欲しいもの',
    navSub: 'WISHLIST',
    accent: '#d4fa54',
    accentRgb: '212, 250, 84',
    heading: '欲しいもの',
    lead: '持っているものより、これから出会うもの。今、気になっている2つ。',
    items: [
      {
        num: '01',
        title: 'AIグラス',
        sub: 'いつもの景色に、新しい視点を。日常の中で、どんな体験ができるのか気になる。',
      },
      {
        num: '02',
        title: 'GPT-6.1 Astra',
        sub: '次に触れてみたい、AIの可能性。気になるものリストに、ひとまず追加。',
      },
    ],
    note: '欲しいものリストも、好奇心と一緒に更新していく。',
  },
];
