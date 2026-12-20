// Sculta-Pipe scripts for the factory. Units are centimetres, Z is up, the belt runs along X and
// its top surface sits at beltTop. Each moving piece is its own script, built around its pivot,
// so the page can animate it. Every station shares one open gantry frame, so the floor reads as
// one family of machines; the tool head is what tells them apart.

export const beltTop = 30;
export const beltWidth = 44;
/** Length of floor one station takes along the belt. */
export const stationPitch = 120;

/** A conveyor section of the given length, centred on the origin. */
export function conveyorScript(length: number): string {
  const legs = Math.max(2, Math.round(length / 80) + 1);
  const legPositions = Array.from({ length: legs }, (_, i) => -length / 2 + 6 + (i * (length - 12)) / (legs - 1));
  const legList = legPositions.flatMap((x) => [`(${x.toFixed(1)}, 18, 0)`, `(${x.toFixed(1)}, -18, 0)`]).join(', ');
  return `
belt = box(${length}, ${beltWidth - 5}, 2.2, z0=${beltTop - 2.2}) | mat("rubber")
rails = box(${length}, 2.5, 6, z0=${beltTop - 4}, at=[(0, ${beltWidth / 2 - 1}, 0), (0, ${-(beltWidth / 2 - 1)}, 0)]) | mat("steel")
bed = box(${length}, ${beltWidth - 2}, 4, z0=${beltTop - 7}) | mat("graphite_soft")
legs = box(4, 4, ${beltTop - 7}, z0=0, at=[${legList}]) | mat("graphite")
feet = box(8, 8, 1.2, z0=0, at=[${legList}]) | mat("graphite_soft")
`;
}

// Gantry heights, bottom to top. The tool tip rests 15 cm above the belt and plunges through it.
const columnTop = 82;
const beamDepth = 9;
const railHeight = 2.5;
/** World height of the bridge's underside (its pivot). */
export const bridgeHeight = columnTop + beamDepth + railHeight;
/** Carriage pivot, measured from the bridge pivot. */
export const carriageOffset = 6;
/** Quill pivot (bottom of the spindle housing), measured from the carriage pivot. */
export const quillOffset = -32;
/** Drill tip, measured from the quill pivot. */
export const tipOffset = -24;
/** Sideways offset of the spindle from the bridge centre line, along the belt. */
export const spindleOffsetX = 15;
/** World height of the drill tip when the quill is fully up. */
export const tipRestHeight = bridgeHeight + carriageOffset + quillOffset + tipOffset;

const columnX = 42;
const columnY = 44;

/** The fixed frame every station shares: plinth, four columns, two beams with rails, a signal tower. */
export const gantryFrameScript = `
plinth = box(${columnX * 2 + 18}, ${columnY * 2 + 22}, 5, z0=0) | bevel(vertical, 4, segs=4) | mat("graphite")
columns = box(9, 9, ${columnTop - 5}, z0=5, at=[(${columnX}, ${columnY}, 0), (${-columnX}, ${columnY}, 0), (${columnX}, ${-columnY}, 0), (${-columnX}, ${-columnY}, 0)])
  | bevel(vertical, 1.6, segs=2) | mat("enamel")
beams = box(${columnX * 2 + 14}, 10, ${beamDepth}, z0=${columnTop}, at=[(0, ${columnY}, 0), (0, ${-columnY}, 0)])
  | bevel(vertical, 1.6, segs=2) | mat("enamel")
rails = box(${columnX * 2 + 10}, 4, ${railHeight}, z0=${columnTop + beamDepth}, at=[(0, ${columnY}, 0), (0, ${-columnY}, 0)]) | mat("steel")
chain = box(4.2, 3, 3, z0=${columnTop + 2}, at=[(${-columnX + 4} + i * 5.4, ${columnY + 6.6}, 0) for i in range(16)]) | mat("graphite_soft")
tower_post = cyl(1, 12, z0=${columnTop + beamDepth}, at=(${-columnX - 2}, ${columnY + 1}, 0)) | mat("graphite")
lamp_red = cyl(2.4, 3.6, z0=${columnTop + beamDepth + 12}, at=(${-columnX - 2}, ${columnY + 1}, 0)) | mat("lamp_off")
lamp_amber = cyl(2.4, 3.6, z0=${columnTop + beamDepth + 15.8}, at=(${-columnX - 2}, ${columnY + 1}, 0)) | mat("lamp_off")
lamp_green = cyl(2.4, 3.6, z0=${columnTop + beamDepth + 19.6}, at=(${-columnX - 2}, ${columnY + 1}, 0)) | mat("lamp_off")
tower_cap = cyl(2.4, 1, z0=${columnTop + beamDepth + 23.4}, at=(${-columnX - 2}, ${columnY + 1}, 0)) | mat("graphite")
`;

/** The bridge spans the belt and slides along it on the rails. Pivot: centre of its underside. */
export const bridgeScript = `
bridge = box(14, ${columnY * 2 + 12}, 11, z0=0) | bevel(vertical, 2.5, segs=3) | mat("enamel")
shoes = box(18, 7, 3, z0=-0.5, at=[(0, ${columnY}, 0), (0, ${-columnY}, 0)]) | mat("graphite")
way = box(2, ${columnY * 2 - 8}, 5, z0=3, at=(7.6, 0, 0)) | mat("steel")
`;

/** Drill carriage: slides across the bridge. Pivot: bridge mid-height on its centre line. */
export const drillCarriageScript = `
carriage = box(12, 18, 30, z0=-20, at=(${spindleOffsetX}, 0, 0)) | bevel(vertical, 2.4, segs=3) | mat("signal")
motor = cyl(5.2, 10, z0=10, at=(${spindleOffsetX}, 0, 0)) | mat("graphite")
fins = box(11.4, 1, 6, z0=12, at=[(${spindleOffsetX}, -3 + i * 2, 0) for i in range(4)]) | mat("graphite_soft")
housing = cyl(4, 12, z0=${quillOffset}, at=(${spindleOffsetX}, 0, 0)) | mat("dark_steel")
`;

/** Drill quill: moves up and down. Pivot: the bottom of the spindle housing. */
export const drillQuillScript = `
quill = cyl(2.4, 30, z0=-9, at=(${spindleOffsetX}, 0, 0)) | mat("steel")
chuck = cone(2.4, 1.4, 5, z0=-14, at=(${spindleOffsetX}, 0, 0)) | mat("dark_steel")
bit = cyl(0.8, 10, z0=${tipOffset}, at=(${spindleOffsetX}, 0, 0)) | mat("steel")
`;

/** Mill carriage: a heavier head with a coolant nozzle. Same pivots as the drill. */
export const millCarriageScript = `
carriage = box(16, 22, 32, z0=-20, at=(${spindleOffsetX}, 0, 0)) | bevel(vertical, 3, segs=3) | mat("signal")
motor = box(14, 14, 14, z0=12, at=(${spindleOffsetX}, 0, 0)) | bevel(vertical, 2, segs=2) | mat("graphite")
vents = box(1, 10, 8, z0=15, at=[(${spindleOffsetX} - 4 + i * 2.6, 0, 0) for i in range(4)]) | mat("graphite_soft")
housing = cyl(5.4, 12, z0=${quillOffset}, at=(${spindleOffsetX}, 0, 0)) | mat("dark_steel")
nozzle = tube([(${spindleOffsetX} + 8, 9, -14), (${spindleOffsetX} + 11, 9, -22), (${spindleOffsetX} + 8, 6, -34), (${spindleOffsetX} + 3, 3, -40)], r=0.9) | mat("graphite_soft")
`;

/** Mill quill: a stubby end mill in a collet. */
export const millQuillScript = `
quill = cyl(3.6, 30, z0=-9, at=(${spindleOffsetX}, 0, 0)) | mat("steel")
collet = cone(3.6, 2.2, 6, z0=-15, at=(${spindleOffsetX}, 0, 0)) | mat("dark_steel")
cutter = cyl(1.6, 9, z0=${tipOffset}, at=(${spindleOffsetX}, 0, 0)) | mat("steel")
`;

// Machine tiers. A faster machine wears its rank where it shows from across the floor: orange
// bands on the bridge (one pair for Mk II, two for Mk III), and a kit on the head itself.

/** Rank bands for a Mk II machine. Pivot: as the bridge. */
export const tierBandsTwoScript = `
bands = box(14.8, 4, 11.8, z0=-0.4, at=[(0, 33, 0), (0, -33, 0)]) | mat("signal")
`;

/** Rank bands for a Mk III machine: a second pair inside the first. */
export const tierBandsThreeScript = `
bands = box(14.8, 4, 11.8, z0=-0.4, at=[(0, 33, 0), (0, -33, 0), (0, 26, 0), (0, -26, 0)]) | mat("signal")
`;

/** Drill Mk II kit: a taller motor, a coolant box on the back and a stripe. Pivot: as the carriage. */
export const drillKitTwoScript = `
stripe = box(12.6, 18.6, 2.4, z0=3, at=(${spindleOffsetX}, 0, 0)) | mat("enamel")
booster = cyl(4.4, 6, z0=20, at=(${spindleOffsetX}, 0, 0)) | mat("dark_steel")
cooler = box(5, 12, 14, z0=-12, at=(${spindleOffsetX - 8}, 0, 0)) | bevel(vertical, 1.2, segs=2) | mat("graphite")
`;

/** Drill Mk III kit: two stripes, a taller motor still, and twin exhaust stacks. */
export const drillKitThreeScript = `
stripes = box(12.6, 18.6, 2.4, z0=0, at=[(${spindleOffsetX}, 0, 3), (${spindleOffsetX}, 0, -2.5)]) | mat("enamel")
booster = cyl(4.4, 10, z0=20, at=(${spindleOffsetX}, 0, 0)) | mat("dark_steel")
cap = cyl(5.2, 1.6, z0=30, at=(${spindleOffsetX}, 0, 0)) | mat("steel")
cooler = box(5, 15, 20, z0=-16, at=(${spindleOffsetX - 8}, 0, 0)) | bevel(vertical, 1.2, segs=2) | mat("graphite")
stacks = cyl(1.3, 12, z0=4, at=[(${spindleOffsetX - 8}, 4, 0), (${spindleOffsetX - 8}, -4, 0)]) | mat("steel")
`;

/** Mill Mk II kit: a stripe, a coolant tank and a second coolant line. Pivot: as the carriage. */
export const millKitTwoScript = `
stripe = box(16.6, 22.6, 2.6, z0=4, at=(${spindleOffsetX}, 0, 0)) | mat("enamel")
tank = cyl(3.6, 16, z0=-10, at=(${spindleOffsetX - 10.5}, 6, 0)) | mat("graphite")
tank_cap = cyl(2.2, 1.6, z0=6, at=(${spindleOffsetX - 10.5}, 6, 0)) | mat("steel")
`;

/** Mill Mk III kit: two stripes, twin tanks and a turbine on the motor. */
export const millKitThreeScript = `
stripes = box(16.6, 22.6, 2.6, z0=0, at=[(${spindleOffsetX}, 0, 4), (${spindleOffsetX}, 0, -2)]) | mat("enamel")
tanks = cyl(3.6, 20, z0=-14, at=[(${spindleOffsetX - 10.5}, 6, 0), (${spindleOffsetX - 10.5}, -6, 0)]) | mat("graphite")
tank_caps = cyl(2.2, 1.6, z0=6, at=[(${spindleOffsetX - 10.5}, 6, 0), (${spindleOffsetX - 10.5}, -6, 0)]) | mat("steel")
turbine = cyl(5.6, 5, z0=26, at=(${spindleOffsetX}, 0, 0)) | mat("dark_steel")
turbine_cap = cyl(3, 2, z0=31, at=(${spindleOffsetX}, 0, 0)) | mat("steel")
`;

/**
 * The foreman's desk, on the floor in front of Line 1 once a foreman is hired: a desk with a
 * screen, a board of job cards, and a lamp the page lights while the foreman has started a job.
 */
export const foremanDeskScript = `
mat_floor = box(96, 70, 1, z0=0) | bevel(vertical, 4, segs=3) | mat("graphite_soft")
desk_top = box(64, 30, 3, z0=34, at=(0, -8, 0)) | bevel(vertical, 2, segs=2) | mat("wood")
desk_legs = box(4, 26, 33, z0=1, at=[(-28, -8, 0), (28, -8, 0)]) | mat("graphite")
screen = box(22, 1.4, 14, z0=41, at=(-12, -16, 0)) | mat("lamp_off")
screen_stand = box(4, 3, 5, z0=37, at=(-12, -16.5, 0)) | mat("graphite")
keyboard = box(16, 6, 1, z0=37, at=(-12, -4, 0)) | mat("graphite")
board_posts = box(3, 3, 70, z0=1, at=[(-36, 26, 0), (36, 26, 0)]) | mat("enamel")
board = box(78, 2, 38, z0=34, at=(0, 26, 0)) | mat("enamel")
cards = box(11, 1, 8, z0=0, at=[(-26, 24.6, 58), (-12, 24.6, 58), (2, 24.6, 58), (-26, 24.6, 46), (-12, 24.6, 46)]) | mat("signal")
cards_done = box(11, 1, 8, z0=0, at=[(16, 24.6, 58), (30, 24.6, 58), (16, 24.6, 46)]) | mat("tote")
lamp_post = cyl(1, 20, z0=72, at=(36, 26, 0)) | mat("graphite")
lamp = cyl(2.6, 4, z0=92, at=(36, 26, 0)) | mat("lamp_off")
stool_seat = cyl(8, 3, segs=32, z0=22, at=(10, -30, 0)) | mat("signal")
stool_leg = cyl(1.6, 21, z0=1, at=(10, -30, 0)) | mat("dark_steel")
stool_foot = cyl(7, 1, segs=32, z0=1, at=(10, -30, 0)) | mat("graphite")
`;

/** Saw carriage. Pivots as the drill. */
export const sawCarriageScript = `
carriage = box(12, 16, 26, z0=-16, at=(${spindleOffsetX}, 0, 0)) | bevel(vertical, 2.4, segs=3) | mat("signal")
motor = cyl(5, 14, axis=x, at=(${spindleOffsetX} + 2, 0, 16)) | mat("graphite")
`;

/** Saw arm and blade guard: lowered like a quill. Pivot: as the drill quill. */
export const sawArmScript = `
arm = box(6, 6, 34, z0=-14, at=(${spindleOffsetX}, 0, 0)) | mat("dark_steel")
guard = cyl(11, 4, axis=x, at=(${spindleOffsetX}, 0, -16)) | cut(box(10, 30, 14, at=(${spindleOffsetX}, 0, -24))) | mat("enamel")
`;
/** The blade's axle, measured from the saw arm pivot. */
export const sawAxle = { x: spindleOffsetX, z: -16 };

/** Saw blade, spun by the page around its own axle (the origin). */
export const sawBladeScript = `
blade = cyl(9.5, 0.8, segs=48, axis=x) | mat("steel")
hub = cyl(2.4, 2, axis=x) | mat("dark_steel")
`;

/** Stock rack at the head of a line: a frame holding sheets of raw plate. */
export const stockRackScript = `
rack = box(56, 52, 4, z0=0) | mat("graphite")
uprights = box(4, 4, 34, z0=4, at=[(-26, -24, 0), (26, -24, 0), (-26, 24, 0), (26, 24, 0)]) | mat("enamel")
shelf = box(56, 52, 2, z0=20) | mat("graphite_soft")
`;

/** A sheet of raw stock, stacked on the rack; the page colours it by material. */
export const stockSheetScript = `
sheet = box(48, 40, 2.2, z0=0) | bevel(vertical, 1.2)
`;

/** Inspection arch: a portal with a scanning light. */
export const inspectionFrameScript = `
plinth = box(70, ${columnY * 2 + 22}, 5, z0=0) | bevel(vertical, 4, segs=4) | mat("graphite")
pillars = box(20, 14, 66, z0=5, at=[(0, ${columnY}, 0), (0, ${-columnY}, 0)]) | bevel(vertical, 4, segs=3) | mat("enamel")
lintel = box(24, ${columnY * 2 + 14}, 14, z0=71) | bevel(vertical, 4, segs=3) | mat("enamel")
window = box(16, ${columnY * 2 - 18}, 1, z0=70.5) | mat("glass")
screen_frame = box(4, 22, 16, at=(0, ${columnY + 9}, 58)) | bevel(vertical, 1) | mat("graphite")
screen = box(1, 18, 12, at=(-2.2, ${columnY + 9}, 58)) | mat("lamp_off")
`;

/** The scanning bar, moved along the belt by the page. Pivot: its centre. */
export const scannerScript = `
scanner = box(1.6, ${beltWidth + 8}, 1.6) | mat("scan_light")
scanner_housing = box(4, ${beltWidth + 12}, 3, z0=1) | mat("graphite")
`;
export const scannerHeight = 66;

// Packing robot: a two-arm robot beside the end of the belt. Shoulder and elbow turn about Z.
export const robotReach = { upper: 40, fore: 34 };
export const robotShoulderHeight = 58;

export const robotBaseScript = `
foot = cyl(13, 4, segs=48, z0=0) | mat("graphite")
column = cyl(8, ${robotShoulderHeight - 4}, segs=48, z0=4) | mat("enamel")
collar = cyl(9, 3, segs=48, z0=${robotShoulderHeight - 6}) | mat("signal")
`;
/** Upper arm, pivot on the shoulder axis, reaching along +X. */
export const robotUpperArmScript = `
upper = box(${robotReach.upper}, 11, 7, z0=0, at=(${robotReach.upper / 2}, 0, 0)) | bevel(vertical, 4.5, segs=4) | mat("enamel")
shoulder_cap = cyl(7, 8, segs=40, z0=0) | mat("enamel")
elbow_cap = cyl(6, 8.5, segs=40, z0=0, at=(${robotReach.upper}, 0, 0)) | mat("graphite")
`;
/** Forearm, pivot on the elbow axis, reaching along +X. */
export const robotForearmScript = `
fore = box(${robotReach.fore}, 9, 6, z0=7, at=(${robotReach.fore / 2}, 0, 0)) | bevel(vertical, 4, segs=4) | mat("enamel")
wrist = cyl(5, 10, segs=32, z0=3, at=(${robotReach.fore}, 0, 0)) | mat("signal")
`;
/** The quill at the end of the forearm, moved up and down. Pivot: its top. */
export const robotQuillScript = `
rod = cyl(1.6, 26, z0=-26) | mat("steel")
cup = cone(1.6, 4.5, 3, z0=-29) | mat("rubber_solid")
`;

/** Tote the robot packs into, on a pallet. */
export const toteScript = `
pallet_top = box(70, 56, 2, z0=10) | mat("wood")
pallet_blocks = box(8, 8, 8, z0=2, at=[(-28, -22, 0), (0, -22, 0), (28, -22, 0), (-28, 22, 0), (0, 22, 0), (28, 22, 0)]) | mat("wood")
pallet_runners = box(70, 9, 2, z0=0, at=[(0, -22, 0), (0, 22, 0)]) | mat("wood")
tote = box(64, 50, 22, z0=12) | bevel(vertical, 3, segs=3) | shell(1.4, open_top=true) | mat("tote")
`;
export const toteFloor = 13.4;

/** Delivery truck, facing +X. */
export const truckScript = `
chassis = box(300, 74, 10, z0=20) | mat("graphite")
cab = box(70, 92, 78, z0=26, at=(115, 0, 0)) | bevel(vertical, 8, segs=4) | mat("enamel")
roof = box(50, 84, 14, z0=104, at=(110, 0, 0)) | bevel(vertical, 6, segs=3) | mat("enamel")
windscreen = box(2, 76, 30, z0=68, at=(150.5, 0, 0)) | mat("glass_dark")
side_windows = box(30, 93, 22, z0=72, at=(128, 0, 0)) | mat("glass_dark")
body = box(210, 96, 110, z0=30, at=(-35, 0, 0)) | bevel(vertical, 3, segs=2) | mat("enamel")
stripe = box(212, 97, 6, z0=46, at=(-35, 0, 0)) | mat("signal")
wheels = cyl(17, 14, segs=36, axis=y, at=[(115, 40, 17), (115, -40, 17), (-60, 40, 17), (-60, -40, 17), (-100, 40, 17), (-100, -40, 17)]) | mat("rubber_solid")
hubs = cyl(8, 15, segs=24, axis=y, at=[(115, 40, 17), (115, -40, 17), (-60, 40, 17), (-60, -40, 17), (-100, 40, 17), (-100, -40, 17)]) | mat("dark_steel")
lamps = box(2, 16, 8, z0=40, at=[(151, 30, 0), (151, -30, 0)]) | mat("lamp_amber")
`;

/** The building floor: a concrete slab the lines stand on. */
export function floorSlabScript(length: number, depth: number): string {
  return `
slab = box(${length}, ${depth}, 6, z0=-6) | bevel(vertical, 10, segs=4) | mat("concrete")
`;
}

/** Painted walkway lines between lines. */
export function walkwayScript(length: number, offsets: number[]): string {
  const list = offsets.map((y) => `(0, ${y}, 0)`).join(', ');
  return `
paint = box(${length}, 3, 0.4, z0=0, at=[${list}]) | mat("paint")
`;
}

/** The yard road along the shipping side. */
export function roadScript(length: number): string {
  return `
road = box(160, ${length}, 2, z0=-6) | mat("asphalt")
kerb = box(6, ${length}, 6, z0=-6, at=(-83, 0, 0)) | mat("concrete")
dashes = box(2, 30, 0.4, z0=-4, at=[(0, -${length / 2} + 30 + i * 60, 0) for i in range(${Math.floor(length / 60)})]) | mat("paint")
`;
}
