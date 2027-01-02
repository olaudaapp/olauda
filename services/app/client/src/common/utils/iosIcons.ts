import { h, type FunctionalComponent } from 'vue';
import {
  CalendarOff as LucideCalendarOff,
  History as LucideHistory,
  createLucideIcon,
} from 'lucide-original';
import paths from '@/assets/sfSymbols.json';

// Unmapped icons, including new imports, keep their Lucide implementation.
export * from 'lucide-original';

const SYMBOL_STROKE_WIDTH = 2;

// SF Symbols 7 SVG paths from brendanballon/sfsymbols-svg (97cfe993), at the
// size they have in a font: the box is one em, so symbols differ in size as they
// do on iOS, and wide ones reach past it (scripts/sf-symbols.py). Lucide supplies sizing, stroke weight,
// currentColor and accessibility attributes just as on the other platforms.
// Each keeps its symbol's name, so the system's menus can show it too
// (src/common/utils/nativeMenu.ts).
function symbol(name: keyof typeof paths) {
  const drawing = createLucideIcon({
    name,
    size: 100,
    node: [
      [
        'path',
        {
          d: paths[name],
          fill: 'currentColor',
          stroke: name.endsWith('.fill') ? 'none' : 'currentColor',
        },
      ],
    ],
  });
  // The app thins out Lucide's icons (App.vue); a symbol keeps its own weight.
  const icon: FunctionalComponent = (props, { slots }) =>
    h(
      drawing,
      { 'stroke-width': SYMBOL_STROKE_WIDTH, overflow: 'visible', ...props },
      slots,
    );
  return Object.assign(icon, { sfSymbol: name });
}

function withTabVariant(name: keyof typeof paths, filled: keyof typeof paths) {
  return Object.assign(symbol(name), { tabVariant: symbol(filled) });
}

export const AlertCircle = symbol('exclamationmark.circle');
export const AlertTriangle = symbol('exclamationmark.triangle');
export const Archive = symbol('archivebox');
export const ArchiveRestore = symbol('arrow.uturn.backward');
export const ArrowDown = symbol('arrow.down');
export const ArrowLeftRight = symbol('arrow.left.arrow.right');
export const ArrowUp = symbol('arrow.up');
export const ArrowUpDown = symbol('arrow.up.arrow.down');
export const ArrowUpRight = symbol('arrow.up.right');
export const Ban = symbol('nosign');
export const Blocks = symbol('puzzlepiece.extension');
export const BookUser = withTabVariant(
  'person.text.rectangle',
  'person.text.rectangle.fill',
);
export const Building2 = symbol('building.2');
// The tab keeps the calendar grid without the circle around the system fill.
export const CalendarDays = withTabVariant('calendar', 'calendar.tab.fill');
// Lucide's drawing on the page, the system's own in its buttons and menus.
export const CalendarOff = Object.assign(LucideCalendarOff, {
  sfSymbol: 'calendar.badge.minus',
});
export const CalendarPlus = symbol('calendar.badge.plus');
export const CalendarRange = symbol('calendar');
export const CalendarSync = symbol('calendar.badge.clock');
export const Camera = symbol('camera');
export const ChartLine = withTabVariant(
  'chart.line.uptrend.xyaxis',
  'chart.bar.fill',
);
export const Check = symbol('checkmark');
export const CheckCircle2 = symbol('checkmark.circle');
export const ChevronDown = symbol('chevron.down');
export const ChevronLeft = symbol('chevron.left');
export const ChevronRight = symbol('chevron.right');
export const ChevronsUpDown = symbol('chevron.up.chevron.down');
export const CircleX = symbol('xmark.circle');
export const Clock = symbol('clock');
export const CloudOff = symbol('icloud.slash');
export const Cog = symbol('gearshape');
export const Contrast = symbol('circle.lefthalf.filled');
export const Copy = symbol('document.on.document');
export const Cpu = symbol('cpu');
export const Database = symbol('externaldrive');
export const DoorOpen = symbol('door.left.hand.open');
export const Download = symbol('arrow.down.to.line');
export const Ellipsis = symbol('ellipsis');
export const Equal = symbol('equal');
export const Eraser = symbol('eraser');
export const Eye = symbol('eye');
export const EyeOff = symbol('eye.slash');
export const FileText = symbol('text.document');
export const FileUp = symbol('document.badge.arrow.up');
export const Filter = symbol('line.3.horizontal.decrease.circle');
export const FingerprintPattern = symbol('touchid');
export const Flag = symbol('flag');
export const Globe = symbol('globe');
export const GraduationCap = symbol('graduationcap');
export const History = Object.assign(LucideHistory, {
  sfSymbol: 'clock.arrow.circlepath',
});
// Home is Apple Music's Home tab drawing, with its continuous roofline and
// open doorway, wherever it shows; never the plain house. The system's tab bar
// shows it from the app's assets (ios/App/App/Assets.xcassets).
export const Home = symbol('house.tab.fill');
export const ImagePlus = symbol('photo.badge.plus');
export const ImageUp = symbol('photo');
export const Info = symbol('info.circle');
export const Key = symbol('key');
export const Languages = symbol('translate');
export const Laptop = symbol('laptopcomputer');
export const Layers = withTabVariant(
  'square.3.layers.3d',
  'square.stack.3d.up.fill',
);
export const LayoutGrid = symbol('square.grid.2x2');
export const Library = symbol('books.vertical');
export const LifeBuoy = symbol('lifepreserver');
export const Link2 = symbol('link');
export const ListFilter = symbol('line.3.horizontal.decrease');
export const ListTodo = symbol('checklist');
export const Lock = symbol('lock.fill');
export const LogOut = symbol('rectangle.portrait.and.arrow.right');
export const Mail = symbol('envelope');
export const MapPin = symbol('mappin');
export const Megaphone = symbol('megaphone');
export const MessageSquarePlus = symbol('plus.bubble');
export const MicOff = symbol('microphone.slash');
export const Minus = symbol('minus');
export const Monitor = symbol('desktopcomputer');
export const MonitorSmartphone = symbol('macbook.and.iphone');
export const Moon = symbol('moon');
export const NotebookPen = symbol('square.and.pencil');
export const NotebookText = withTabVariant('book.pages', 'book.pages.fill');
export const PanelLeft = symbol('sidebar.left');
export const Paperclip = symbol('paperclip');
export const Pencil = symbol('pencil');
export const PieChart = symbol('chart.pie');
export const Pin = symbol('pin.fill');
export const PinOff = symbol('pin.slash');
export const Plus = symbol('plus');
export const Redo2 = symbol('arrow.uturn.forward');
export const RotateCcw = symbol('arrow.counterclockwise');
export const RotateCw = symbol('arrow.clockwise');
export const ScanFace = symbol('faceid');
export const ScanText = symbol('document.viewfinder');
export const ScrollText = withTabVariant('scroll', 'scroll.fill');
export const Search = symbol('magnifyingglass');
export const Server = withTabVariant('server.rack', 'externaldrive.fill');
export const Settings = symbol('gearshape');
export const Share = symbol('square.and.arrow.up');
export const Shield = symbol('shield');
export const ShieldAlert = withTabVariant(
  'exclamationmark.shield',
  'exclamationmark.shield.fill',
);
export const ShieldBan = symbol('xmark.shield');
export const ShieldCheck = symbol('checkmark.shield');
export const ShieldOff = symbol('shield.slash');
export const Smartphone = symbol('iphone');
export const Star = symbol('star');
export const Sun = symbol('sun.max');
export const SunMoon = symbol('circle.lefthalf.filled');
export const Table = symbol('tablecells');
export const Trash2 = symbol('trash');
export const Undo2 = symbol('arrow.uturn.backward');
export const Upload = symbol('arrow.up.to.line');
export const UserRound = symbol('person');
export const UserRoundCog = symbol('person.crop.circle');
export const UserRoundKey = symbol('person.badge.key');
export const UserRoundPlus = symbol('person.badge.plus');
export const UserRoundX = symbol('person.badge.minus');
export const UserX = symbol('person.crop.circle.badge.xmark');
export const UsersRound = withTabVariant('person.2', 'person.2.fill');
export const Wifi = symbol('wifi');
export const WifiOff = symbol('wifi.slash');
export const X = symbol('xmark');
export const ZoomIn = symbol('plus.magnifyingglass');
export const ZoomOut = symbol('minus.magnifyingglass');

export { Home as House, Key as KeyRound, Key as LucideKeyRound };
