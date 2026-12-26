const imageUrl = (photoId, width = 900) => (
  `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=${width}&q=85`
)

const dishPhotos = {
  'masala dosa': 'photo-1668236543090-82eba5ee5976',
  'mysore masala dosa': 'photo-1694849789325-914b71ab4075',
  'rava upma': 'photo-1630409349197-b733a524b24e',
  'idli sambar': 'photo-1589301760014-d929f3979dbc',
  'hyderabadi chicken biryani': 'photo-1589302168068-964664d93dc0',
  'butter chicken': 'photo-1603894584373-5ac82b2ae398',
  'paneer butter masala': 'photo-1631452180519-c014fe946bc7',
  'chilli paneer': 'photo-1690401767645-595de0e0e5f8',
  'veg hakka noodles': 'photo-1617622141675-d3005b9067c5',
  'kung pao chicken': 'photo-1605704922285-e82455dba38b',
  'pani puri': 'photo-1760263051331-0e4d3dafc9ff',
  'prawn curry': 'photo-1632660345494-9cc2607f89c2',
  'veg thali': 'photo-1588644525273-f37b60d78512',
  'aloo paratha': 'photo-1580064003296-29deb3521370',
  'bhel puri': 'photo-1788618817416-77683bd32819',
  'samosa': 'photo-1601050690597-df0568f70950',
  'pav bhaji': 'photo-1753357303396-704b5abe8945',
  'peanut chikki': 'photo-1772985503334-62b9690905c5',
  'vada pav': 'photo-1750767397012-3413ba4fdbc7',
  'chole bhature': 'photo-1788602564560-9bcbf0f9acb6',
  'fish curry': 'photo-1654863404432-cac67587e25d',
  'fish fry': 'photo-1765265432611-17d3f2da2d5d',
  'crab masala': 'photo-1587209310286-b61cdacd694c',
  'quinoa salad': 'photo-1623428187969-5da2dcea5ebf',
  'fruit custard': 'photo-1665654232800-5acbeaceae2b',
  'gulab jamun': 'photo-1666190092159-3171cf0fbb12',
  'chocolate brownie': 'photo-1606313564200-e75d5e30476c',
}

const restaurantExteriorPhotos = [
  'photo-1566669572994-16c2e3548d74',
  'photo-1596104514460-3f3aa35a5776',
  'photo-1596104622595-3fcabbc91d23',
  'photo-1596517447156-4408f27791ae',
  'photo-1598515502440-30a8cf591be9',
  'photo-1628678223366-c0669ef47ac1',
  'photo-1631697886838-91dddc28fb46',
  'photo-1639923537027-dab33a82ebd4',
  'photo-1664282186346-641c6a05e58e',
  'photo-1672154008766-7e95321fb845',
  'photo-1699786677697-1e8f45a69e9e',
  'photo-1730386114671-b1112a4c3959',
  'photo-1730388053823-01c5c456b766',
  'photo-1735917567827-8fabd79877a9',
  'photo-1737683703343-e12b2220c15d',
  'photo-1747629417823-bdcfab524220',
  'photo-1748919152185-3e850e8a3f0d',
  'photo-1752754331999-a20ee211ec20',
  'photo-1752754515468-ee3ff120f15a',
  'photo-1752754515512-68fc8c8d2760',
  'photo-1752758059737-534f102a318b',
  'photo-1758701446511-0c87a9aaddc0',
  'photo-1758701446898-83d8dcf6309c',
  'photo-1758813358985-4dfef4364bf3',
  'photo-1759082495727-1dd64cba3ae2',
  'photo-1759165440303-834f518cf0ec',
  'photo-1759300633646-1e076529f60e',
  'photo-1760243875503-e6a689f4f5a8',
  'photo-1761065110228-803e1fbc3d0a',
  'photo-1761199664437-f289fd76ed4f',
  'photo-1761824197809-9f1a3b33266c',
  'photo-1761999108942-96a681907225',
  'photo-1761999108946-56ffb07cd9cc',
  'photo-1762049213138-f7bde3b97f6e',
  'photo-1762420873770-20c9fc64e69c',
  'photo-1762420956988-3f1afac7c9a9',
  'photo-1762680850399-c085c8d15afe',
  'photo-1762868387680-ac65a289f879',
  'photo-1762882807578-2dd7fd881d8e',
  'photo-1763031089681-f7b3115b7e25',
  'photo-1763142164907-f68cccac1325',
  'photo-1763272594460-23642cc52cb4',
  'photo-1763296479677-f65f9a011c1b',
  'photo-1765009434133-88a3608a60df',
  'photo-1765267718033-bdba51e4b8f3',
  'photo-1765375382538-c641c2bbfdd1',
  'photo-1765532862164-5fac091dabae',
  'photo-1765612897073-7dedd63f58fb',
  'photo-1765947386597-6cef2f3ed98a',
  'photo-1766230091811-eb1f348a399a',
  'photo-1766469515855-dc221ac9989e',
  'photo-1766482864965-3e13ccd133e6',
  'photo-1766722507295-e5c8b6247b09',
  'photo-1767034228661-cf4e67345167',
  'photo-1767297848310-09e7dc21d20f',
  'photo-1767469195051-7e66279c8f26',
  'photo-1767678316305-5b227fad776b',
  'photo-1767713362918-d6db856570ba',
  'photo-1767976517714-b89c53a4158a',
  'photo-1768120147807-8236818aa9f2',
  'photo-1768204039803-f16e8100e7f6',
  'photo-1768488857069-c9efd4842304',
  'photo-1768705020632-84862c1be172',
  'photo-1768812141741-4ee1bf3d9095',
  'photo-1768881341411-9d05958b5531',
  'photo-1768910529634-72367d0965d8',
  'photo-1769476966731-9d7d7b6d2a05',
  'photo-1769612958217-38d84fe9d16e',
  'photo-1769672085948-2df5861ea01e',
  'photo-1769693679423-97bc160c34c0',
  'photo-1769777455812-d6e02695c569',
  'photo-1769777467056-35c36237dc4f',
  'photo-1769984834254-673f70ed7275',
  'photo-1770029884743-24752b761e7f',
  'photo-1770136475193-e2015920bdcd',
  'photo-1770144018343-e29e62badf8f',
  'photo-1770222873510-fef6a8455462',
  'photo-1770463133012-2d98df096f29',
  'photo-1770591134725-02ae54b51756',
  'photo-1770998312182-9bea1a43ba19',
  'photo-1771092022403-d7be90ce8152',
  'photo-1771350957329-37538b82457f',
  'photo-1771896902541-f5b52bbe477b',
  'photo-1772442034172-9771a0f23bdc',
  'photo-1773020607433-7bdd3bf3fdee',
  'photo-1773156191860-e351c137da47',
  'photo-1773212886987-169ec5e013c4',
  'photo-1773580223580-f4b03f08a9b7',
  'photo-1773580223631-d01f1341dc36',
  'photo-1774108289616-9635c6d45490',
  'photo-1774342825797-897a359e85a5',
  'photo-1774350009471-236d4b507480',
  'photo-1774451606621-29acdcc6937d',
  'photo-1774538659546-76fbf97148a4',
  'photo-1774571872275-44980223da46',
  'photo-1775057553868-dae5c645ba53',
  'photo-1775057554469-d618500df580',
  'photo-1775137589797-9092b6ea3a39',
  'photo-1775326715367-f8e8ec3bbb0d',
  'photo-1775326715378-8c131e5c4186',
  'photo-1776885008598-e058e7cedc54',
  'photo-1777196896653-50ed1aa4f336',
  'photo-1777455965903-3964e81daee7',
  'photo-1779488401741-65c194d98078',
  'photo-1779912602687-c0d380ce3c76',
  'photo-1780084635537-a9cdd3add102',
  'photo-1780332693272-e08ac61c4df9',
  'photo-1780381260327-7eaf791914df',
  'photo-1780435092780-d48d224ce02d',
  'photo-1780519051896-324fede66d42',
  'photo-1780691437136-d20c998306f8',
  'photo-1780815226625-af77c4474f44',
  'photo-1781513411598-1a5606989493',
  'photo-1781617320896-5a18493ae744',
  'photo-1781617320898-26c0f61ac0bc',
  'photo-1781617320946-7d4978abbba8',
  'photo-1781707176066-4565e186e42d',
  'photo-1782479831998-cbfb1158871c',
  'photo-1783253142883-b9c3780b98be',
  'photo-1783616200642-c5cda93fe927',
]

const palettes = [
  ['#f8bd6d', '#d35c47', '#5b8a55'],
  ['#f4a8a8', '#9f4772', '#688f78'],
  ['#f2d474', '#b7563d', '#678c56'],
  ['#e9a96b', '#a93f42', '#4f7e68'],
  ['#efc3a2', '#bb5b5b', '#788c4c'],
]

function stableIndex(value, length) {
  let hash = 0
  for (const character of String(value)) {
    hash = (hash * 31 + character.charCodeAt(0)) | 0
  }
  return Math.abs(hash) % length
}

function normalizeName(name) {
  return name
    .toLowerCase()
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function escapeXml(value) {
  return value.replace(/[<>&'"]/g, (character) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;',
  })[character])
}

function dishIllustration(name) {
  const normalizedName = normalizeName(name)
  const palette = palettes[stableIndex(normalizedName, palettes.length)]
  const [base, accent, garnish] = palette
  const kind = /dosa|paratha|roll/.test(normalizedName)
    ? 'flatbread'
    : /noodles/.test(normalizedName)
      ? 'noodles'
      : /salad|quinoa/.test(normalizedName)
        ? 'salad'
        : /thali/.test(normalizedName)
          ? 'thali'
          : /biryani|fried rice|rice|upma|khichdi/.test(normalizedName)
        ? 'rice'
            : /brownie|custard|gulab jamun|rasmalai|chikki/.test(normalizedName)
              ? 'dessert'
              : /fish|crab|prawn/.test(normalizedName)
                ? 'seafood'
                : /idli/.test(normalizedName)
                  ? 'idli'
                  : /puri|bhel|samosa|dabeli|chaat|bhature|vada/.test(normalizedName)
                    ? 'snack'
                    : 'curry'

  const food = {
    flatbread: `
      <path d="M205 180 Q320 95 435 180 Q320 260 205 180Z" fill="${base}"/>
      <path d="M224 178 Q320 120 416 178" fill="none" stroke="#fff0c2" stroke-width="7" stroke-linecap="round"/>
      <path d="M235 195 Q320 232 405 195" fill="none" stroke="${accent}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="174" cy="225" r="22" fill="${garnish}"/><circle cx="464" cy="225" r="22" fill="${accent}"/>
    `,
    noodles: `
      <path d="M195 165 Q245 105 290 166 T385 166 T465 165 M190 190 Q240 135 290 190 T390 190 T470 190 M210 215 Q255 160 300 215 T390 215 T450 215" fill="none" stroke="${base}" stroke-width="13" stroke-linecap="round"/>
      <circle cx="250" cy="145" r="9" fill="${garnish}"/><circle cx="370" cy="145" r="9" fill="${garnish}"/><circle cx="325" cy="235" r="10" fill="${accent}"/>
    `,
    rice: `
      <ellipse cx="320" cy="184" rx="122" ry="70" fill="${base}"/>
      <path d="M222 176 Q260 145 292 176 T355 176 T418 176 M218 193 Q258 162 294 193 T360 193 T420 193 M238 211 Q270 184 305 211 T372 211 T402 211" fill="none" stroke="#fff2cc" stroke-width="6" stroke-linecap="round"/>
      <circle cx="278" cy="156" r="9" fill="${garnish}"/><circle cx="350" cy="218" r="9" fill="${garnish}"/><circle cx="385" cy="157" r="8" fill="${accent}"/>
    `,
    dessert: `
      <circle cx="270" cy="180" r="42" fill="${base}"/><circle cx="365" cy="180" r="42" fill="${accent}"/>
      <circle cx="270" cy="180" r="23" fill="#fff3dd"/><circle cx="365" cy="180" r="23" fill="#fff3dd"/>
      <path d="M228 229 Q320 255 408 225" fill="none" stroke="${garnish}" stroke-width="10" stroke-linecap="round"/>
    `,
    seafood: `
      <path d="M215 185 Q285 110 380 184 Q285 258 215 185Z" fill="${base}"/>
      <path d="M380 184 L435 145 L435 223Z" fill="${accent}"/><circle cx="270" cy="174" r="8" fill="#fff7dc"/>
      <path d="M245 212 Q295 238 350 205" fill="none" stroke="${garnish}" stroke-width="8" stroke-linecap="round"/>
    `,
    snack: `
      ${/vada/.test(normalizedName)
        ? `<circle cx="270" cy="175" r="34" fill="${base}"/><circle cx="365" cy="175" r="34" fill="${accent}"/><circle cx="320" cy="220" r="28" fill="${base}"/><circle cx="210" cy="225" r="18" fill="${garnish}"/>`
        : `<path d="M230 215 L270 135 L312 215Z" fill="${base}"/><path d="M320 215 L365 135 L408 215Z" fill="${accent}"/><circle cx="202" cy="166" r="20" fill="${garnish}"/><circle cx="438" cy="170" r="20" fill="${base}"/><circle cx="320" cy="231" r="13" fill="${garnish}"/>`}
    `,
    idli: `
      <circle cx="270" cy="169" r="36" fill="#fff8e9"/><circle cx="350" cy="169" r="36" fill="#fff8e9"/><circle cx="310" cy="220" r="36" fill="#fff8e9"/>
      <circle cx="415" cy="220" r="22" fill="${accent}"/><circle cx="210" cy="220" r="18" fill="${garnish}"/>
    `,
    salad: `
      <path d="M230 208 Q200 158 252 142 Q273 172 250 205 M280 223 Q261 166 316 145 Q334 177 302 222 M342 214 Q345 159 393 151 Q413 185 365 222" fill="${garnish}"/>
      <circle cx="272" cy="184" r="17" fill="${base}"/><circle cx="360" cy="190" r="17" fill="${accent}"/><circle cx="315" cy="229" r="15" fill="${base}"/>
    `,
    thali: `
      <circle cx="270" cy="176" r="43" fill="${base}"/><circle cx="370" cy="176" r="43" fill="${accent}"/>
      <circle cx="320" cy="232" r="35" fill="${garnish}"/><circle cx="211" cy="226" r="25" fill="#fff4df"/><circle cx="429" cy="226" r="25" fill="#fff4df"/>
    `,
    curry: `
      <ellipse cx="320" cy="184" rx="118" ry="70" fill="${accent}"/>
      <circle cx="270" cy="170" r="22" fill="${base}"/><circle cx="335" cy="200" r="25" fill="${base}"/>
      <circle cx="384" cy="163" r="18" fill="${base}"/><circle cx="298" cy="216" r="8" fill="${garnish}"/>
      <circle cx="360" cy="148" r="8" fill="${garnish}"/>
    `,
  }[kind]

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${base}"/><stop offset="1" stop-color="${accent}"/></linearGradient></defs>
    <rect width="640" height="360" fill="url(#bg)"/>
    <circle cx="510" cy="58" r="115" fill="#fff" opacity=".13"/><circle cx="110" cy="320" r="130" fill="#fff" opacity=".12"/>
    <ellipse cx="320" cy="190" rx="174" ry="126" fill="#fff9ef"/><ellipse cx="320" cy="184" rx="145" ry="99" fill="#f4eadc"/>
    ${food}
    <title>${escapeXml(name)}</title>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export function getDishPhoto(name) {
  const normalizedName = normalizeName(name)
  const photoId = dishPhotos[normalizedName]
  return photoId ? imageUrl(photoId) : null
}

export function getDishImage(name) {
  return getDishPhoto(name) || dishIllustration(name)
}

export function getDishIllustration(name) {
  return dishIllustration(name)
}

export function getRestaurantExteriorPhoto(seed) {
  const number = Number(String(seed).match(/\d+$/)?.[0])
  const index = Number.isInteger(number) && number > 0 && number <= restaurantExteriorPhotos.length
    ? number - 1
    : stableIndex(seed, restaurantExteriorPhotos.length)
  return imageUrl(restaurantExteriorPhotos[index], 1000)
}
