/*
 * Every icon of the app, named by what it stands for: the symbol Apple has for
 * it, which the iOS app shows, and the drawing of the web and Android. Nothing
 * else takes icons from Lucide, so a thing looks the same wherever it shows.
 *
 * Whatever opens or creates a thing has the icon of that thing, the same as its
 * tab or page: "New Note" has the NoteIcon. Only what is done to the thing
 * already open has the icon of the action.
 */
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowDownWideNarrow,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpNarrowWide,
  Ban,
  Bell,
  Blocks,
  CalendarOff,
  CalendarRange,
  Camera,
  ChartLine,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Circle,
  CircleAlert,
  CircleCheck,
  CircleQuestionMark,
  CircleX,
  Clock,
  CloudOff,
  Cog,
  Columns2,
  Copy,
  Database,
  DoorOpen,
  Download,
  Ellipsis,
  Equal,
  EyeOff,
  FileText,
  FingerprintPattern,
  Flag,
  Gauge,
  Globe,
  GraduationCap,
  History,
  Info,
  Key,
  KeyRound,
  Languages,
  Laptop,
  Layers,
  LayoutGrid,
  Library,
  LifeBuoy,
  Link2,
  ListFilter,
  LogOut,
  Mail,
  Megaphone,
  MessageSquarePlus,
  MicOff,
  Minus,
  Monitor,
  MonitorSmartphone,
  Moon,
  Paperclip,
  Pencil,
  PieChart,
  Pin,
  PinOff,
  Plus,
  Redo2,
  RotateCcw,
  RotateCwSquare,
  ScanFace,
  ScanText,
  ScrollText,
  Server,
  Settings,
  Share,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Sun,
  SunMoon,
  Table,
  Timer,
  Trash2,
  TriangleAlert,
  Undo2,
  Upload,
  UserRound,
  UserRoundKey,
  UserRoundPlus,
  UserRoundX,
  UsersRound,
  Wifi,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut,
} from '@lucide/vue';
import { appIcon } from '@/common/utils/appIcon';
import { symbol } from '@/common/utils/sfSymbol';

// Settled at build time, so a build keeps the drawings of its own platform only.
const ios = import.meta.env.MODE === 'ios';

// ─── Places ──────────────────────────────────────────────────────────────────

// Apple Music's Home tab drawing, with its continuous roofline and open
// doorway; never the plain house. The system's tab bar shows it from the app's
// assets (ios/App/App/Assets.xcassets).
export const HomeIcon = ios ? symbol('house.tab.fill') : appIcon('home');
export const TaskIcon = ios ? symbol('checklist') : appIcon('tasks');
// Tabs keep the grid, without the circle around the system's own fill.
export const ScheduleIcon = ios
  ? symbol('calendar', 'calendar.tab.fill')
  : appIcon('schedule');
export const NoteIcon = ios
  ? symbol('book.pages', 'book.pages.fill')
  : appIcon('notes');
export const SearchIcon = ios ? symbol('magnifyingglass') : appIcon('search');
export const SidebarIcon = ios ? symbol('sidebar.left') : appIcon('sidebar');

// ─── What a group holds ──────────────────────────────────────────────────────

export const GroupIcon = ios ? symbol('person.2', 'person.2.fill') : UsersRound;
export const MemberIcon = GroupIcon;
export const InviteIcon = ios ? symbol('person.badge.plus') : UserRoundPlus;
export const MissingMemberIcon = ios
  ? symbol('person.badge.minus')
  : UserRoundX;
export const BanIcon = ios ? symbol('nosign') : Ban;
export const MutedIcon = ios ? symbol('microphone.slash') : MicOff;
export const PermissionIcon = ios ? symbol('key') : Key;
export const RegionIcon = ios ? symbol('globe') : Globe;
export const AnnouncementIcon = ios ? symbol('megaphone') : Megaphone;

export const SubjectIcon = ios ? symbol('books.vertical') : Library;
export const CourseIcon = ios ? symbol('graduationcap') : GraduationCap;
export const AllCoursesIcon = ios ? symbol('square.grid.2x2') : LayoutGrid;

export const LessonIcon = ios ? symbol('tablecells') : Table;
export const TimeIcon = ios ? symbol('clock') : Clock;
export const AbWeeksIcon = ios ? symbol('rectangle.split.2x1') : Columns2;
export const ScheduleChangeIcon = ios
  ? symbol('arrow.left.arrow.right')
  : ArrowLeftRight;
export const DayOffIcon = ios ? symbol('calendar.badge.minus') : CalendarOff;
// Like the icons of Apple's and Google's calendar. One more calendar would be
// hard to tell from the schedule and the days off.
export const CalendarAppIcon = ios
  ? symbol('31.square')
  : appIcon('calendarApp');
export const MonthsIcon = ios ? symbol('calendar') : CalendarRange;
export const DateIcon = ScheduleIcon;
export const RecapIcon = ios ? symbol('clock.arrow.circlepath') : History;

export const FilesIcon = ios ? symbol('paperclip') : Paperclip;
export const DocumentIcon = ios ? symbol('text.document') : FileText;
export const SpreadsheetIcon = ios ? symbol('tablecells') : Table;
export const PresentationIcon = ios ? symbol('chart.pie') : PieChart;
export const RemarkIcon = ios ? symbol('plus.bubble') : MessageSquarePlus;
export const PrivateIcon = ios ? symbol('lock.fill') : appIcon('lock');

// ─── The account ─────────────────────────────────────────────────────────────

export const AccountIcon = ios ? symbol('person') : UserRound;
export const SettingsIcon = ios ? symbol('gearshape') : Settings;
export const GeneralIcon = ios ? symbol('gearshape') : Cog;
export const HelpIcon = ios
  ? symbol('questionmark.circle')
  : CircleQuestionMark;
export const NotificationIcon = ios ? symbol('bell') : Bell;
export const LanguageIcon = ios ? symbol('translate') : Languages;
export const ThemeIcon = ios ? symbol('circle.lefthalf.filled') : SunMoon;
export const LightThemeIcon = ios ? symbol('sun.max') : Sun;
export const DarkThemeIcon = ios ? symbol('moon') : Moon;

export const SecurityIcon = ios ? symbol('shield') : Shield;
export const PasswordIcon = ios ? symbol('key') : KeyRound;
export const PasskeyIcon = ios ? symbol('person.badge.key') : UserRoundKey;
export const FaceIcon = ios ? symbol('faceid') : ScanFace;
export const FingerprintIcon = ios ? symbol('touchid') : FingerprintPattern;
export const TwoFactorIcon = ios ? symbol('checkmark.shield') : ShieldCheck;
export const TwoFactorOffIcon = ios ? symbol('shield.slash') : ShieldOff;
export const RecoveryCodesIcon = ios ? symbol('lifepreserver') : LifeBuoy;
export const AssistantIcon = ios ? symbol('puzzlepiece.extension') : Blocks;
export const DevicesIcon = ios
  ? symbol('macbook.and.iphone')
  : MonitorSmartphone;
export const PhoneIcon = ios ? symbol('iphone') : Smartphone;
export const LaptopIcon = ios ? symbol('laptopcomputer') : Laptop;
export const ComputerIcon = ios ? symbol('desktopcomputer') : Monitor;

// ─── Actions on what is open ─────────────────────────────────────────────────

export const EditIcon = ios ? symbol('pencil') : Pencil;
export const DeleteIcon = ios ? symbol('trash') : Trash2;
export const ShareIcon = ios ? symbol('square.and.arrow.up') : Share;
export const StopSharingIcon = ios ? symbol('eye.slash') : EyeOff;
export const PinIcon = ios ? symbol('pin.fill') : Pin;
export const UnpinIcon = ios ? symbol('pin.slash') : PinOff;
export const ArchiveIcon = ios ? symbol('archivebox') : Archive;
export const UnarchiveIcon = ios
  ? symbol('arrow.uturn.backward')
  : ArchiveRestore;
export const InfoIcon = ios ? symbol('info.circle') : Info;
export const ReportIcon = ios ? symbol('flag') : Flag;
export const LinkIcon = ios ? symbol('link') : Link2;
export const CopyIcon = ios ? symbol('document.on.document') : Copy;
export const ScanIcon = ios ? symbol('document.viewfinder') : ScanText;
export const CameraIcon = ios ? symbol('camera') : Camera;
export const UploadIcon = ios ? symbol('arrow.up.to.line') : Upload;
export const DownloadIcon = ios ? symbol('arrow.down.to.line') : Download;
export const FilterIcon = ios
  ? symbol('line.3.horizontal.decrease')
  : ListFilter;
export const UndoIcon = ios ? symbol('arrow.uturn.backward') : Undo2;
export const RedoIcon = ios ? symbol('arrow.uturn.forward') : Redo2;
export const ResetIcon = ios ? symbol('arrow.counterclockwise') : RotateCcw;
export const RotateIcon = ios ? symbol('rotate.right') : RotateCwSquare;
export const ZoomInIcon = ios ? symbol('plus.magnifyingglass') : ZoomIn;
export const ZoomOutIcon = ios ? symbol('minus.magnifyingglass') : ZoomOut;
export const SignOutIcon = ios
  ? symbol('rectangle.portrait.and.arrow.right')
  : LogOut;
export const LeaveIcon = SignOutIcon;

// ─── States ──────────────────────────────────────────────────────────────────

export const DoneIcon = ios ? symbol('checkmark.circle') : CircleCheck;
export const NotDoneIcon = ios ? symbol('circle') : Circle;
export const ErrorIcon = ios ? symbol('exclamationmark.circle') : CircleAlert;
export const WarningIcon = ios
  ? symbol('exclamationmark.triangle')
  : TriangleAlert;
export const FailureIcon = ios ? symbol('xmark.circle') : CircleX;
export const OnlineIcon = ios ? symbol('wifi') : Wifi;
export const OfflineIcon = ios ? symbol('wifi.slash') : WifiOff;
export const UnreachableIcon = ios ? symbol('icloud.slash') : CloudOff;

// ─── Parts of controls ───────────────────────────────────────────────────────

export const PlusIcon = ios ? symbol('plus') : Plus;
export const MinusIcon = ios ? symbol('minus') : Minus;
export const CheckIcon = ios ? symbol('checkmark') : Check;
// The checkbox draws it in along its line, which a symbol's shape has not.
export const TickIcon = Check;
export const CloseIcon = ios ? symbol('xmark') : X;
export const MoreIcon = ios ? symbol('ellipsis') : Ellipsis;
export const GripIcon = ios ? symbol('equal') : Equal;
export const ChevronDownIcon = ios ? symbol('chevron.down') : ChevronDown;
export const ChevronLeftIcon = ios ? symbol('chevron.left') : ChevronLeft;
export const ChevronRightIcon = ios ? symbol('chevron.right') : ChevronRight;
export const ChevronUpDownIcon = ios
  ? symbol('chevron.up.chevron.down')
  : ChevronsUpDown;
export const ArrowUpIcon = ios ? symbol('arrow.up') : ArrowUp;
export const ArrowDownIcon = ios ? symbol('arrow.down') : ArrowDown;

// ─── The superadmin pages ────────────────────────────────────────────────────

export const SuperadminIcon = SecurityIcon;
export const OverviewIcon = ios
  ? symbol('gauge.with.needle', 'gauge.with.needle.fill')
  : Gauge;
export const UserIcon = GroupIcon;
// The people stand for the users there, in the tab beside it.
export const AdminGroupIcon = ios
  ? symbol('square.3.layers.3d', 'square.stack.3d.up.fill')
  : Layers;
export const LogIcon = ios ? symbol('scroll', 'scroll.fill') : ScrollText;
export const NewestFirstIcon = ios ? symbol('arrow.down') : ArrowDownWideNarrow;
export const OldestFirstIcon = ios ? symbol('arrow.up') : ArrowUpNarrowWide;
export const AnalyticsIcon = ios
  ? symbol('chart.line.uptrend.xyaxis', 'chart.bar.fill')
  : ChartLine;
export const AdminSecurityIcon = ios
  ? symbol('exclamationmark.shield', 'exclamationmark.shield.fill')
  : ShieldAlert;
export const ServerIcon = ios
  ? symbol('server.rack', 'externaldrive.fill')
  : Server;
export const DatabaseIcon = ios ? symbol('externaldrive') : Database;
export const JobIcon = ios ? symbol('timer') : Timer;
export const EmailIcon = ios ? symbol('envelope') : Mail;
export const AccessIcon = ios ? symbol('door.left.hand.open') : DoorOpen;
