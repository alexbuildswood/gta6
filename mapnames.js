// Names printed on the official Leonida map, so a pin can fill in "Where it is".
// [name, bigger area or '', kind, left, top, right, bottom] in a 1652 x 2261 copy of the map.
// kind: a = town, neighborhood or island, p = landmark, w = water. Boxes are rough: about where each one sits, not its border.
const MAP_W = 1652, MAP_H = 2261;                    // one grid square, about 172 wide, is one mile
const MAP_NAMES = [
  ['Hyde Island', '', 'a', 905, 215, 1035, 305], ['Saint Attaway Islands', '', 'a', 840, 283, 910, 312], ['Frampton Islands', '', 'a', 1015, 275, 1110, 375],
  ['Featherstone Islands', '', 'a', 555, 347, 690, 440], ['Bonanza', '', 'a', 745, 298, 835, 350], ['Moreau', '', 'a', 830, 366, 876, 384],
  ['East Lummox County', '', 'a', 1020, 385, 1090, 415], ['Grayson', '', 'a', 590, 460, 665, 528], ['Mount Kalaga National Park', '', 'a', 700, 480, 910, 595],
  ['South West Lummox County', '', 'a', 592, 530, 678, 562], ['Millport', '', 'a', 1050, 488, 1165, 552], ['Zephyr Islands', '', 'a', 375, 480, 540, 615],
  ['North Leonard County', '', 'a', 945, 556, 1030, 588], ['Richard Barebone State Park', '', 'a', 1130, 583, 1218, 645], ['Little Hardin Island', '', 'a', 1235, 515, 1300, 640],
  ['Draper Island', '', 'a', 345, 628, 470, 725], ['North Kelly County', '', 'a', 775, 618, 850, 650], ['Manifest Canyon', '', 'a', 615, 652, 670, 685],
  ['Ambrosia', '', 'a', 850, 725, 948, 868], ['Frogswater', '', 'a', 698, 766, 768, 788], ['Waning Sands', '', 'a', 1155, 700, 1252, 855],
  ['Vinewood Beach', '', 'a', 1256, 665, 1325, 860], ['Port Gellhorn', '', 'a', 480, 715, 552, 905], ['Wild Hog Point', '', 'a', 380, 825, 455, 910],
  ['Belville', '', 'a', 1030, 870, 1140, 945], ['Leaf Links', '', 'a', 1232, 905, 1328, 980], ['South Leonard County', '', 'a', 932, 920, 1100, 1055],
  ['Emerald Springs', '', 'a', 733, 935, 790, 966], ['Gellhorn', '', 'a', 555, 1000, 610, 1022], ['Buckskin Swamp', '', 'a', 750, 990, 895, 1130],
  ['Decor District', 'Vice City', 'a', 1170, 963, 1225, 997], ['Stockyard', 'Vice City', 'a', 1168, 1008, 1225, 1028], ['La Perle', 'Vice City', 'a', 1100, 1035, 1148, 1062],
  ['Bayside', 'Vice City', 'a', 1165, 1055, 1212, 1080], ['Rockridge', 'Vice City', 'a', 1050, 1112, 1108, 1140], ['Crosstown', 'Vice City', 'a', 1122, 1110, 1182, 1136],
  ['Flam', 'Vice City', 'a', 1172, 1132, 1204, 1150], ['Vice City', '', 'a', 1035, 1035, 1215, 1430], ['Little Cuba', 'Vice City', 'a', 1062, 1196, 1120, 1222],
  ['Downtown', 'Vice City', 'a', 1132, 1196, 1190, 1235], ['Salton', 'Vice City', 'a', 1005, 1210, 1048, 1240], ['Balsero', 'Vice City', 'a', 940, 1108, 992, 1150],
  ['Tequesta', 'Vice City', 'a', 1085, 1325, 1140, 1365], ['Tequesta Retreat', '', 'a', 1168, 1322, 1232, 1362], ['Peacock Bay', '', 'a', 1065, 1432, 1132, 1462],
  ['Southside', '', 'a', 1000, 1455, 1060, 1482], ['Bluegrass', '', 'a', 880, 1395, 972, 1465],
  ['Penmarch Isle', '', 'a', 1285, 988, 1355, 1012], ['Washington Island', '', 'a', 1343, 962, 1402, 992], ['Oldby Island', '', 'a', 1360, 1022, 1402, 1046],
  ['Rialto Islands', '', 'a', 1245, 1042, 1290, 1070], ['Casanova Island', '', 'a', 1292, 1058, 1340, 1084], ['Catalan Island', '', 'a', 1215, 1076, 1256, 1102],
  ['Vespucci Island', '', 'a', 1258, 1088, 1304, 1113], ['Starfish Island', '', 'a', 1268, 1140, 1330, 1182], ['Waxman Island', '', 'a', 1235, 1195, 1312, 1215],
  ['Washington Beach', 'Vice Beach', 'a', 1362, 900, 1452, 1042], ['Vice Beach', '', 'a', 1362, 1045, 1450, 1165], ['Ocean Beach', 'Vice Beach', 'a', 1375, 1170, 1455, 1310],
  ['Port Vice City', '', 'a', 1200, 1238, 1385, 1300], ['Dalton Island', '', 'a', 1355, 1312, 1465, 1405], ['Gloriana Key', '', 'a', 1240, 1332, 1350, 1455], ['Catalan Key', '', 'a', 1150, 1395, 1235, 1520],
  ['South Kelly County', '', 'a', 615, 1128, 690, 1160], ['West Vice-Dale County', '', 'a', 710, 1196, 795, 1226], ['Capri', '', 'a', 410, 1132, 540, 1265],
  ['Breakwater Quarry', '', 'a', 578, 1240, 855, 1440], ['Big Pine', '', 'a', 625, 1398, 676, 1418], ['Bobcat Key', '', 'a', 495, 1330, 570, 1525], ['Bobcat Key', '', 'a', 412, 1265, 530, 1330],
  ['Grassrivers', '', 'a', 640, 1445, 862, 1552], ['Watson Bay', '', 'a', 643, 1525, 742, 1640], ['Hamlet', '', 'a', 862, 1490, 980, 1645], ['South Vice-Dale', '', 'a', 990, 1500, 1075, 1555],
  ['Pelican Valley', '', 'a', 800, 1590, 940, 1720], ['Corsair Key', '', 'a', 1080, 1575, 1145, 1740], ['Shoeless Keys', '', 'a', 968, 1698, 1040, 1730],
  ['Key Lento', '', 'a', 860, 1768, 1020, 1950], ['Riquezas Keys', '', 'a', 285, 1855, 398, 1955], ['Goose Key', '', 'a', 400, 1828, 512, 1930], ['Mile Zero Air Station', '', 'a', 388, 1935, 512, 2008],
  ['Southwind', '', 'a', 512, 1882, 590, 1960], ['Permit Keys', '', 'a', 565, 1862, 640, 1925], ['Maroon Key', '', 'a', 700, 1932, 772, 1968], ['Abismo Key', '', 'a', 628, 1980, 795, 2028],
  ['Sandbars', '', 'a', 185, 775, 292, 1000], ['Crude Islands', '', 'a', 272, 945, 350, 1010], ['Belpoint', '', 'a', 255, 1100, 368, 1292],
  ['MacAlister Gold Mine', '', 'p', 752, 355, 805, 398], ['Tallaloko Lakeside Resort', '', 'p', 965, 405, 1030, 428], ['Father Scrumpy’s Red Apple Orchard', '', 'p', 540, 645, 614, 670],
  ['Thrillbilly Mud Club', '', 'p', 725, 665, 828, 758], ['Ambrosia Raceway Park', '', 'p', 865, 684, 920, 718], ['Ambrosia Rodeo Association', '', 'p', 850, 734, 896, 764], ['Allied Crystal', '', 'p', 892, 832, 922, 858],
  ['Mount Hailes Country Club', '', 'p', 1045, 572, 1160, 690], ['Sabal Palms', '', 'p', 1140, 722, 1188, 738], ['Evergreen Mall of Waning Sands', '', 'p', 1158, 768, 1222, 792],
  ['Wild Hog Airfield', '', 'p', 420, 838, 460, 864], ['Howe Dairy', '', 'p', 696, 843, 745, 860], ['Tucker’s Citrus Farms', '', 'p', 755, 853, 808, 878], ['Chateau Cellerica', '', 'p', 1028, 850, 1066, 876],
  ['Cellerica', '', 'p', 1060, 912, 1098, 930], ['Gellhorn Raceway', '', 'p', 420, 930, 522, 1105], ['Leonida State Prison', '', 'p', 640, 1030, 692, 1052],
  ['Fleeca Field', '', 'p', 1035, 1092, 1066, 1114], ['Sahara Arena', '', 'p', 1178, 1156, 1210, 1178], ['Tisha Wocka Flea Market', '', 'p', 888, 1123, 940, 1146], ['Salton Memorial Island', '', 'p', 1262, 1114, 1328, 1136],
  ['Vice City International Airport', '', 'p', 815, 1222, 1030, 1320], ['Vice City International Airport', '', 'p', 900, 1320, 1030, 1395], ['Vice City Oceanarium', '', 'p', 1195, 1378, 1244, 1398], ['Courtland Park', '', 'p', 1160, 1410, 1206, 1432],
  ['Sahara Network Data Center', '', 'p', 728, 1392, 794, 1416], ['Peacock Estates', '', 'p', 1070, 1482, 1112, 1504], ['Henry J Edwards Airport', '', 'p', 568, 1470, 636, 1500],
  ['Hamlet Correctional Institution', '', 'p', 885, 1505, 936, 1536], ['Paradise RV Park', '', 'p', 760, 1524, 798, 1548], ['Boone Speedway', '', 'p', 872, 1565, 928, 1592], ['T.H. Power Station', '', 'p', 1010, 1562, 1078, 1645],
  ['Okchiloha Bay', '', 'w', 682, 280, 760, 304], ['Partridge Bay', '', 'w', 1007, 254, 1082, 272], ['Moreau River', '', 'w', 890, 322, 964, 336], ['San Malo Bay', '', 'w', 510, 476, 586, 492],
  ['Lake Tallaloko', '', 'w', 1000, 435, 1062, 492], ['Millport Basin', '', 'w', 1186, 505, 1262, 522], ['Draper Bay', '', 'w', 386, 768, 450, 786], ['Lake Leonida', '', 'w', 935, 630, 1064, 782],
  ['Borrachero Sound', '', 'w', 324, 918, 422, 936], ['Capri Sound', '', 'w', 324, 1137, 392, 1154], ['Tortoise Lake', '', 'w', 500, 1164, 532, 1190], ['Nehrling River', '', 'w', 595, 1240, 700, 1282],
  ['Three Toe Lake', '', 'w', 778, 1238, 806, 1272], ['Bobcat Bight', '', 'w', 432, 1331, 484, 1347], ['Catalan Bay', '', 'w', 1342, 1300, 1406, 1316], ['Gulf of Leonida', '', 'w', 60, 1300, 280, 1700],
  ['Peregrine Bay', '', 'w', 1028, 1658, 1092, 1674], ['Leonida Bay', '', 'w', 560, 1700, 680, 1760], ['Cottonmouth Lake', '', 'w', 812, 1722, 872, 1745], ['Gambit Bay', '', 'w', 900, 1772, 954, 1788],
  ['Atlantic Ocean', '', 'w', 1370, 500, 1595, 880], ['Atlantic Ocean', '', 'w', 1500, 900, 1595, 1700], ['Leonida Straits', '', 'w', 300, 2080, 1000, 2200],
];

// Turns a pin (fractions of the map) into words: "Allied Crystal, Ambrosia", "Ocean Beach, Vice Beach" or "Northeast of Hamlet"
function nameSpot(pin) {
  const x = pin.x * MAP_W, y = pin.y * MAP_H;
  const near = MAP_NAMES.map(([name, big, kind, l, t, r, b]) => {
    const dx = Math.max(l - x, 0, x - r), dy = Math.max(t - y, 0, y - b), far = Math.hypot(dx, dy);
    // small boxes win when a pin is inside or beside several, and water has to be close to beat land
    return { name, big, kind, far, score: far * (kind === 'w' ? 2 : 1) + Math.sqrt((r - l) * (b - t)) / 8, cx: (l + r) / 2, cy: (t + b) / 2 };
  }).sort((a, b) => a.score - b.score);
  const area = near.find(n => n.kind !== 'p'), mark = near.filter(n => n.kind === 'p' && n.far <= 14).sort((a, b) => a.far - b.far || a.score - b.score)[0];
  if (mark) {
    const town = area.kind !== 'a' ? '' : area.big && area.far <= 45 ? area.big : area.far <= 2 ? area.name : '';
    return town && !mark.name.includes(town) ? `${mark.name}, ${town}` : mark.name;
  }
  const full = area.big ? `${area.name}, ${area.big}` : area.name;
  if (area.far <= 45) return full;
  const way = ['East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest', 'North', 'Northeast'][(Math.round(Math.atan2(y - area.cy, x - area.cx) / (Math.PI / 4)) + 8) % 8];
  return `${way} of ${full}`;
}
