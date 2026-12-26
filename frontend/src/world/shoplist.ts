/** What is behind the glass. The names are general ones: the real shops change, and their brands are theirs. */
export type Kind = 'clothes' | 'shelves' | 'food' | 'play'
export interface Shop { am: string; en: string; kind: Kind; back: string; ink: string }
const shop = (am: string, en: string, kind: Kind, back: string, ink = '#ffffff'): Shop => ({ am, en, kind, back, ink })

/** Ten shops on every floor: five on the left from the front to the back, then five on the right. */
export const shops: Shop[][] = [
  [
    shop('ቡና', 'Coffee', 'food', '#4b2413', '#ffd9a0'), shop('ሽቶ', 'Perfume', 'shelves', '#5a1d4a', '#ffe3f4'), shop('ውበት', 'Beauty', 'shelves', '#f3d3dc', '#6d1029'), shop('ሞባይል', 'Phones', 'shelves', '#14213d'), shop('ሱፐርማርኬት', 'Supermarket', 'shelves', '#0d6b45', '#eafff3'),
    shop('ጌጣጌጥ', 'Jewellery', 'shelves', '#1a1a1f', '#f3cf7a'), shop('መነጽር', 'Eyewear', 'shelves', '#f4f1ea', '#1d3b78'), shop('ፋርማሲ', 'Pharmacy', 'shelves', '#ffffff', '#0d6b45'), shop('ሰዓት', 'Watches', 'shelves', '#22252e', '#e6d3a8'), shop('ኬክ ቤት', 'Cakes', 'food', '#f7d9e3', '#8e1528'),
  ],
  [
    shop('የሴቶች ልብስ', 'Women', 'clothes', '#f1e4d6', '#5c2a1a'), shop('የወንዶች ልብስ', 'Men', 'clothes', '#1b2430'), shop('የሐበሻ ልብስ', 'Habesha dress', 'clothes', '#ffffff', '#1e8e50'), shop('ጂንስ', 'Denim', 'clothes', '#1f4e86'), shop('ስፖርት', 'Sport', 'clothes', '#c2410c'),
    shop('ሙሽራ', 'Bridal', 'clothes', '#fff7f2', '#a8803a'), shop('ልብስ ስፌት', 'Tailor', 'clothes', '#3a2a22', '#f0d9b5'), shop('ሻርፕ', 'Scarves', 'clothes', '#7a1f4e'), shop('ቆዳ', 'Leather', 'clothes', '#5a3216', '#ffe6c2'), shop('ወጣቶች', 'Young style', 'clothes', '#f7c12b', '#1b1512'),
  ],
  [
    shop('ጫማ', 'Shoes', 'shelves', '#ffffff', '#c22a24'), shop('ቦርሳ', 'Bags', 'shelves', '#2f2430', '#f6d9c0'), shop('መጫወቻ', 'Toys', 'shelves', '#e0a010', '#2a1300'), shop('መጻሕፍት', 'Books', 'shelves', '#1d3b78', '#e6eeff'), shop('ስጦታ', 'Gifts', 'shelves', '#b3202c'),
    shop('የልጆች ጫማ', 'Kids shoes', 'shelves', '#2f8f98'), shop('ኤሌክትሮኒክስ', 'Electronics', 'shelves', '#10131c', '#7fd0ff'), shop('የቤት ዕቃ', 'Home', 'shelves', '#e9e2d4', '#4b3629'), shop('ሻንጣ', 'Luggage', 'shelves', '#39424e'), shop('ሥነ ጥበብ', 'Art and craft', 'shelves', '#6b3fa0'),
  ],
  [
    shop('ባህላዊ ምግብ', 'Ethiopian kitchen', 'food', '#1e6b3c', '#ffe08a'), shop('ፒዛ', 'Pizza', 'food', '#b3202c'), shop('በርገር', 'Burgers', 'food', '#e0a010', '#2a1300'), shop('ጁስ', 'Fresh juice', 'food', '#e8590c'), shop('አይስክሬም', 'Ice cream', 'food', '#f9d5e5', '#7a1f4e'),
    shop('ጥብስ', 'Grill', 'food', '#2b1510', '#ff9d4d'), shop('ሻዋርማ', 'Shawarma', 'food', '#f4f1ea', '#8e1528'), shop('ኑድል', 'Noodles', 'food', '#10131c', '#ff6a6a'), shop('ዳቦ ቤት', 'Bakery', 'food', '#a35a10', '#fff6e0'), shop('ሻይ ቡና', 'Tea and coffee', 'food', '#4b2413', '#ffd9a0'),
  ],
  [
    shop('አርኬድ', 'Arcade', 'play', '#0d2f74', '#7fe0ff'), shop('ቪ አር', 'Virtual reality', 'play', '#2a0f52', '#e39bff'), shop('ውድድር', 'Racing', 'play', '#b3202c'), shop('ልደት', 'Birthday rooms', 'play', '#f062b4', '#ffffff'), shop('ኮንሶል', 'Console games', 'play', '#0c5a63', '#dffbff'),
    shop('የልጆች ዞን', 'Kids zone', 'play', '#f7c12b', '#0d2f74'), shop('ቦርድ ጌም', 'Board games', 'play', '#1e8e50'), shop('መኪና', 'Bumper cars', 'play', '#e8590c'), shop('ፎቶ', 'Photo booth', 'play', '#ffffff', '#b3202c'), shop('ፖፕኮርን', 'Popcorn', 'food', '#c22a24', '#ffe08a'),
  ],
]
