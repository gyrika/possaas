/**
 * Bata Kade's dishes' photos until the shop takes its own (2026-11-25): src/shop/photos/<food>.jpg,
 * 240 x 240, shown in the Register cards' photo square. A photo the owner sets on the Menu screen
 * replaces one of these; "no photo" hides it. Dishes of the same food share a picture (both Rice &
 * Curry tabs, the three string hoppers).
 *
 * Free stock photos, no attribution needed except the last group below: Unsplash (unsplash.com/photos/<id>, as
 * images.unsplash.com/photo-<id>) and Pixabay (pixabay.com, the number at the end of the file name).
 * Unsplash: rice-fish 1761314036779-84078bec535c ·
 * rice-egg 1777312820610-8d5321fd45ad · rice-special 1791012833696-f167d14d6cdf ·
 * fried-rice-chicken 1603133872878-684f208fb84b · fried-rice-egg 1512058564366-18510be2db19 ·
 * fried-rice-mixed 1672856399675-8c099efbe0e2 · biriyani 1631515243349-e0cb75fb8d3a ·
 * green-gram 1788629531508-c0d971473c37 · noodles 1585032226651-759b368d7246 ·
 * bread-dhal 1606491956689-2ea866880c84 · bread-potato 1708782344137-21c48d98dfcc ·
 * egg-curry 1764315197254-94385571df22 · chicken-curry 1708782344490-9026aaa5eec7 ·
 * roll 1787273670681-b1886c2807a3 · paratha 1708783741187-ff1d081d87da · ulundu-wade 1730191843435-073792ba22bc ·
 * plain-tea 1546641555-20676239fb5d · milk-tea 1595434091143-b375ced5fe5c · coffee 1514432324607-a09d9b4aefdd ·
 * milk-coffee 1577590835286-1cdd24c08fd7 · malt-drink 1517578239113-b03992dcdd25 ·
 * soft-drink 1605712916345-6ef6bcc2e29c · water 1616118132534-381148898bb4 · orange-drink 1600271886742-f049cd451bba ·
 * faluda 1630823184409-1c6014968038 · pepsi 1629203849820-fdd70d49c38e · coca-cola 1567103472667-6898f3a79cf2 ·
 * sprite 1690988109041-458628590a9e · mirinda 1566846128021-b940b0eec910 · 7up 1624517286326-62fc932dffca ·
 * ginger-beer 1576153880408-4ac632dc83b2 · popsicle 1528826058331-d59e395cfe43 · buns 1632552544552-3ca612a328ac ·
 * muffin 1637861004744-0f846ef2df40 · yoghurt 1571230389215-b34a89739ef1 · jelly 1597396979329-42c7aeca23ba ·
 * watalappan 1702728109878-c61a98d80491 (a caramel pudding, the nearest there was).
 * Pixabay: rice-vegetable 6324799 · rice-chicken 6303122 · kottu-egg 6319360 · kottu-chicken 6319357 ·
 * milk-rice 6314070 · pol-roti 6303133 · chickpeas 6322037 · string-hoppers 6308472 · roti 6324791 ·
 * parippu-wade 6305690.
 *
 * These need attribution (added 2026-12-02), cropped to the square:
 * aloe-vera: flickr.com/photos/27284887@N03/7213038842 (CC BY) · from Wikimedia Commons:
 * halapa "Ada or Ela Ada.jpg" (CC BY-SA 4.0; a leaf-wrapped sweet, the nearest there was) ·
 * thosai "Dosa (Plain).jpg" (CC BY-SA 4.0). patis.jpg and pancake.jpg are pictures the owner sent (pancake: IRO's Kitchen).
 */
const files = import.meta.glob<string>('./photos/*.jpg', { eager: true, query: '?url', import: 'default' });
const byName: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice('./photos/'.length, -'.jpg'.length), url]));

/** Each dish's food, by its menu id (bataKade.ts). */
const FOOD: Readonly<Record<string, string>> = {
  'new-rc-m-vege': 'rice-vegetable', 'new-rc-d-vege': 'rice-vegetable', 'new-rc-d-student': 'rice-vegetable',
  'new-rc-m-fish': 'rice-fish', 'new-rc-d-fish': 'rice-fish',
  'new-rc-m-egg': 'rice-egg', 'new-rc-d-egg': 'rice-egg',
  'new-rc-m-chicken': 'rice-chicken', 'new-rc-d-chicken': 'rice-chicken',
  'new-rc-d-special': 'rice-special', 'new-ml-biriyani': 'biriyani',
  'new-br-bread-dhal': 'bread-dhal', 'new-br-bread-egg': 'egg-curry', 'new-br-bread-chicken': 'chicken-curry',
  'new-ml-milk-rice': 'milk-rice', 'new-ml-pol-roti': 'pol-roti',
  'new-ml-green-gram': 'green-gram', 'new-ml-chickpeas': 'chickpeas', 'new-ml-noodles': 'noodles',
  'new-sh-plain': 'string-hoppers', 'new-sh-egg': 'string-hoppers', 'new-sh-chicken': 'string-hoppers',
  'new-fr-chicken': 'fried-rice-chicken', 'new-fr-egg': 'fried-rice-egg', 'new-fr-mixed': 'fried-rice-mixed',
  'new-kt-egg': 'kottu-egg', 'new-kt-chicken': 'kottu-chicken',
  'new-rt-egg-roti-plain': 'roti', 'new-rt-egg-roti-gravy': 'roti', 'new-rt-paratha': 'paratha', 'new-ml-thosai': 'thosai',
  'new-rt-ulundu-wade-plain': 'ulundu-wade', 'new-rt-ulundu-wade-gravy': 'ulundu-wade', 'new-rt-wade': 'parippu-wade',
  'new-rt-egg-roll-egg': 'roll', 'new-rt-egg-roll-fish': 'roll', 'new-ml-patis': 'patis',
  // Stand-ins until the shop takes its own: shawarma a roll, sandwich and toast a bread plate.
  'new-se-shawarma': 'roll', 'new-se-sandwich': 'bread-potato', 'new-se-bread-toast': 'bread-potato',
  'new-ml-pancake': 'pancake', 'new-ml-halapa': 'halapa',
  'new-hd-kahata': 'plain-tea', 'new-ot-plain-tea': 'plain-tea', 'new-ot-milk-tea': 'milk-tea',
  'new-ot-coffee': 'coffee', 'new-hd-nescafe': 'coffee', 'new-ot-milk-coffee': 'milk-coffee',
  'new-ot-nestomalt': 'malt-drink', 'new-ot-milo': 'malt-drink',
  'new-dr-coke': 'coca-cola', 'new-dr-sprite': 'sprite', 'new-dr-pepsi': 'pepsi', 'new-dr-fanta': 'orange-drink',
  'new-dr-mirinda-400': 'mirinda', 'new-dr-7up-400': '7up', 'new-dr-egb': 'ginger-beer', 'new-dr-soda-1500': 'soft-drink',
  'new-dr-water': 'water', 'new-dr-buddy': 'soft-drink', 'new-dr-sun-crush': 'orange-drink',
  'new-dr-md-mixed-fruit': 'orange-drink', 'new-dr-aloe-vera': 'aloe-vera', 'new-dr-vibe': 'soft-drink',
  'new-ot-yoghurt': 'yoghurt', 'new-ot-jelly': 'jelly', 'new-ot-watalappan': 'watalappan',
};

/** Bata Kade's photo for a dish, by its menu id; undefined for a dish of his own made later. */
export const SHOP_PHOTOS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(FOOD).flatMap(([id, food]) => (byName[food] ? [[id, byName[food]]] : [])));
