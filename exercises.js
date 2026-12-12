// Exercise library and 3-day program.
// Equipment: dumbbells, flat bench, exercise mat.
// bend: "none" = no bending over, "mild" = slight lean with support, "floor" = done on the mat.
const EXERCISES = {
  warmup: {
    name: "Warm-up (5–7 min)",
    muscles: "Whole body",
    bend: "none",
    equipment: "Walkpad",
    steps: [
      "Walk on the walkpad for 4–5 minutes at an easy-to-brisk pace, swinging your arms.",
      "Arm circles: 10 forwards, 10 backwards.",
      "Hip circles: hands on hips, 10 each direction.",
      "Sit-to-stand from your bench: 10 slow reps, no weight.",
      "Wall push-ups: 10 easy reps."
    ],
    cues: [
      "Move easily — raise your heart rate, don't tire yourself out.",
      "No walkpad handy? March on the spot for 2 minutes instead.",
      "Set your dumbbells on the bench or a chair now so you never lift them off the floor."
    ],
    mistakes: ["Skipping it. Joints at 38+ appreciate a proper warm-up."],
    video: "5 minute standing warm up for beginners"
  },
  gobletBoxSquat: {
    name: "Goblet Box Squat (to bench)",
    muscles: "Thighs, glutes, core",
    bend: "none",
    equipment: "1 dumbbell + bench",
    steps: [
      "Stand in front of the bench, feet shoulder-width apart, toes slightly out.",
      "Hold one dumbbell vertically against your chest with both hands (like a goblet).",
      "Push your hips back and bend your knees to lower slowly until you lightly touch the bench.",
      "Without relaxing, drive through your whole foot to stand back up tall."
    ],
    cues: ["Chest up, elbows down.", "Knees track over your toes.", "3 seconds down, 1 second up."],
    mistakes: ["Knees caving inward.", "Flopping onto the bench.", "Heels lifting off the floor."],
    video: "goblet box squat form"
  },
  benchPress: {
    name: "Dumbbell Bench Press",
    muscles: "Chest, shoulders, triceps",
    bend: "none",
    equipment: "2 dumbbells + bench",
    steps: [
      "Sit on the end of the bench with the dumbbells resting on your thighs.",
      "Lie back, using your knees to help bring the dumbbells up beside your chest.",
      "Press the dumbbells up until your arms are straight above your chest.",
      "Lower slowly until your elbows are just below bench level, then press again.",
      "To finish: bring the dumbbells to your chest, then to your thighs, and sit up."
    ],
    cues: ["Feet flat on the floor.", "Shoulder blades squeezed back into the bench.", "Elbows at about 45° from your body."],
    mistakes: ["Elbows flared straight out to the sides.", "Bouncing at the bottom.", "Dropping the dumbbells to the floor at the end."],
    video: "dumbbell bench press form beginner"
  },
  chestSupportedRow: {
    name: "Chest-Supported Row (lying on bench)",
    muscles: "Upper back, lats, rear shoulders, biceps",
    bend: "none",
    equipment: "2 dumbbells + bench",
    steps: [
      "Place the dumbbells on the floor beside the head end of the bench FIRST — or have them on a chair next to it.",
      "Lie face down on the bench with your chin just past the end.",
      "Let your arms hang straight down holding the dumbbells.",
      "Pull your elbows up and back towards your hips, squeezing your shoulder blades.",
      "Lower slowly. If the dumbbells touch the floor, stop just short."
    ],
    cues: ["Chest stays on the bench.", "Pull with your back, not by shrugging.", "Pause 1 second at the top."],
    mistakes: ["Lifting your chest off the bench.", "Jerking the weight.", "Neck craned upward — look at the floor."],
    video: "prone chest supported dumbbell row flat bench"
  },
  benchRow: {
    name: "One-Arm Bench Row",
    muscles: "Upper back, lats, biceps",
    bend: "mild",
    equipment: "1 dumbbell + bench",
    steps: [
      "Put one knee and the same-side hand on the bench; other foot on the floor.",
      "Hold the dumbbell (start it on the bench beside you) with your arm hanging straight.",
      "Pull the dumbbell up towards your hip, leading with your elbow.",
      "Lower slowly. Do all reps, then switch sides."
    ],
    cues: ["Back flat like a table — the bench supports you.", "Pull to your hip, not your chest."],
    mistakes: ["Twisting the torso.", "Rounding the lower back.", "Shrugging."],
    video: "one arm dumbbell bench row form"
  },
  seatedPress: {
    name: "Seated Dumbbell Shoulder Press",
    muscles: "Shoulders, triceps",
    bend: "none",
    equipment: "2 dumbbells + bench",
    steps: [
      "Sit upright on the bench with feet flat (sit near a wall for back support if you like).",
      "Hold dumbbells at shoulder height, palms forward (or facing each other if more comfortable).",
      "Press the dumbbells overhead until your arms are nearly straight.",
      "Lower slowly back to shoulder height."
    ],
    cues: ["Ribs down, don't arch your lower back.", "Wrists stacked over elbows.", "Exhale as you press."],
    mistakes: ["Arching the back.", "Banging dumbbells together.", "Lowering too fast."],
    video: "seated dumbbell shoulder press form"
  },
  inclinePushup: {
    name: "Bench Push-up (hands on bench)",
    muscles: "Chest, shoulders, triceps, core",
    bend: "none",
    equipment: "Bench (or kitchen counter for easier)",
    steps: [
      "Place hands on the edge of the bench slightly wider than shoulders.",
      "Walk your feet back so your body is a straight line from head to heels.",
      "Lower your chest towards the bench by bending your elbows.",
      "Push back up until your arms are straight."
    ],
    cues: ["Squeeze glutes, brace your stomach.", "Too hard? Use a kitchen counter or wall.", "Elbows at about 45°."],
    mistakes: ["Hips sagging.", "Head poking forward.", "Half reps."],
    video: "incline push up on bench form"
  },
  splitSquat: {
    name: "Dumbbell Split Squat",
    muscles: "Thighs, glutes, balance",
    bend: "none",
    equipment: "1–2 dumbbells (wall for balance)",
    steps: [
      "Stand in a long stride: one foot forward, the other back on its toes.",
      "Hold a dumbbell in one hand and rest the other hand on a wall if needed.",
      "Lower straight down by bending both knees — only as deep as is comfortable.",
      "Push through the front foot to stand back up. Do all reps, then switch legs."
    ],
    cues: ["Torso stays upright.", "Front knee over the middle of the foot.", "Start with partial depth and build up."],
    mistakes: ["Stance too narrow (wobbly).", "Front heel lifting.", "Slamming the back knee down."],
    video: "dumbbell split squat form beginner"
  },
  stepUp: {
    name: "Dumbbell Step-up",
    muscles: "Thighs, glutes, balance",
    bend: "none",
    equipment: "Bottom stair (or bench if low enough) + dumbbells",
    steps: [
      "Stand facing a step, dumbbells at your sides (or bodyweight to start).",
      "Place one whole foot on the step.",
      "Drive through that foot to step up until standing tall.",
      "Step back down slowly. Do all reps, then switch legs."
    ],
    cues: ["Push through the heel of the top foot.", "Hold a rail if needed and use one dumbbell.", "Minimal push off the bottom foot."],
    mistakes: ["Step too high (knee above hip).", "Knee caving in.", "Bouncing off the back foot."],
    video: "dumbbell step up form"
  },
  lateralRaise: {
    name: "Standing Lateral Raise",
    muscles: "Side shoulders",
    bend: "none",
    equipment: "2 light dumbbells",
    steps: [
      "Stand tall, dumbbells by your sides, slight bend in the elbows.",
      "Raise your arms out to the side to shoulder height.",
      "Pause briefly, then lower slowly."
    ],
    cues: ["Use LIGHT weights.", "Lead with the elbows.", "Stop at shoulder height."],
    mistakes: ["Swinging the body.", "Shrugging.", "Going too heavy."],
    video: "dumbbell lateral raise form"
  },
  hammerCurl: {
    name: "Hammer Curl",
    muscles: "Biceps, forearms",
    bend: "none",
    equipment: "2 dumbbells",
    steps: [
      "Stand tall, dumbbells by your sides with palms facing your body.",
      "Keeping elbows pinned to your sides, curl the dumbbells up to your shoulders.",
      "Squeeze, then lower slowly to full arm extension."
    ],
    cues: ["Elbows stay still.", "2 seconds down."],
    mistakes: ["Rocking the body.", "Elbows drifting forward."],
    video: "dumbbell hammer curl form"
  },
  bicepCurl: {
    name: "Seated Dumbbell Biceps Curl",
    muscles: "Biceps",
    bend: "none",
    equipment: "2 dumbbells + bench",
    steps: [
      "Sit tall on the end of the bench, dumbbells by your sides, palms facing forward.",
      "Curl the dumbbells up while keeping your elbows by your sides.",
      "Squeeze at the top, lower slowly."
    ],
    cues: ["Control the lowering.", "Full range of motion."],
    mistakes: ["Swinging.", "Half reps."],
    video: "seated dumbbell bicep curl form"
  },
  overheadTricep: {
    name: "Seated Overhead Triceps Extension",
    muscles: "Triceps",
    bend: "none",
    equipment: "1 dumbbell + bench",
    steps: [
      "Sit tall on the bench, holding one dumbbell with both hands under the top plate, arms overhead.",
      "Keeping elbows pointing forward, lower the dumbbell behind your head.",
      "Straighten your arms to lift it back up."
    ],
    cues: ["Elbows close to your head.", "Ribs down.", "Start light."],
    mistakes: ["Elbows flaring wide.", "Arching the back."],
    video: "seated overhead dumbbell tricep extension form"
  },
  farmerCarry: {
    name: "Farmer's Carry",
    muscles: "Grip, core, shoulders, posture",
    bend: "none",
    equipment: "2 dumbbells",
    steps: [
      "Pick up the dumbbells from the bench (not the floor).",
      "Stand tall with shoulders back and down.",
      "Walk slowly around the room for the target time.",
      "Put the dumbbells back on the bench."
    ],
    cues: ["Tall posture.", "Short, controlled steps.", "Breathe normally."],
    mistakes: ["Leaning or slouching.", "Shrugging."],
    video: "farmers carry form"
  },
  woodChop: {
    name: "Standing Wood Chop (high to hip)",
    muscles: "Core, obliques, shoulders",
    bend: "none",
    equipment: "1 light dumbbell",
    steps: [
      "Stand with feet wider than shoulders, holding one dumbbell with both hands.",
      "Start with the dumbbell up by one shoulder.",
      "Rotate and bring it diagonally down to the opposite hip — stop at hip height.",
      "Return under control. Do all reps, then switch sides."
    ],
    cues: ["Pivot the back foot as you rotate.", "Move from trunk and hips.", "Light weight, smooth reps."],
    mistakes: ["Reaching to the floor.", "Yanking the weight."],
    video: "standing dumbbell wood chop form"
  },
  gluteBridge: {
    name: "Glute Bridge (mat)",
    muscles: "Glutes, hamstrings, lower back",
    bend: "floor",
    equipment: "Mat (optional dumbbell on hips)",
    steps: [
      "Lie on your back on the mat, knees bent, feet flat and hip-width apart.",
      "Arms by your sides. Optionally rest a dumbbell across your hips and hold it.",
      "Squeeze your glutes and push through your heels to lift your hips until knees, hips and shoulders form a straight line.",
      "Hold 2 seconds at the top, then lower slowly."
    ],
    cues: ["Squeeze glutes hard at the top.", "Push through heels.", "Ribs down — don't over-arch."],
    mistakes: ["Arching the lower back instead of using glutes.", "Feet too far from hips."],
    video: "glute bridge proper form"
  },
  deadBug: {
    name: "Dead Bug (mat)",
    muscles: "Deep core",
    bend: "floor",
    equipment: "Mat",
    steps: [
      "Lie on your back, arms pointing at the ceiling, knees bent at 90° above your hips.",
      "Press your lower back gently into the mat.",
      "Slowly lower the opposite arm and leg towards the floor while keeping your back flat.",
      "Return and switch sides. That's 1 rep each side."
    ],
    cues: ["Slow — 3 seconds out, 3 seconds back.", "Exhale as you extend.", "Lower back stays glued to the mat."],
    mistakes: ["Lower back lifting off the mat.", "Rushing."],
    video: "dead bug exercise proper form"
  },
  birdDog: {
    name: "Bird Dog (mat)",
    muscles: "Core, lower back, glutes",
    bend: "floor",
    equipment: "Mat",
    steps: [
      "Kneel on the mat on all fours: hands under shoulders, knees under hips.",
      "Brace your stomach and reach one arm forward and the opposite leg back.",
      "Hold 2 seconds with your back flat, then return.",
      "Alternate sides. That's 1 rep each side."
    ],
    cues: ["Imagine balancing a glass of water on your back.", "Reach long, not high."],
    mistakes: ["Twisting the hips.", "Arching the back as the leg lifts."],
    video: "bird dog exercise proper form"
  }
};

// type: "reps" (default), "time" (seconds) or "check" (just tick it).
// perSide: done on each side. Mat exercises are placed last so you only get down once.
const PROGRAM = {
  A: {
    title: "Day A — Full Body (Push focus)",
    items: [
      { id: "warmup", type: "check" },
      { id: "gobletBoxSquat", min: 8, max: 12 },
      { id: "benchPress", min: 8, max: 12 },
      { id: "chestSupportedRow", min: 8, max: 12 },
      { id: "seatedPress", min: 8, max: 12 },
      { id: "farmerCarry", type: "time", min: 30, max: 45 },
      { id: "gluteBridge", min: 10, max: 15 }
    ]
  },
  B: {
    title: "Day B — Full Body (Pull & Arms)",
    items: [
      { id: "warmup", type: "check" },
      { id: "splitSquat", min: 6, max: 10, perSide: true },
      { id: "benchRow", min: 8, max: 12, perSide: true },
      { id: "inclinePushup", min: 6, max: 12 },
      { id: "lateralRaise", min: 10, max: 15 },
      { id: "hammerCurl", min: 8, max: 12 },
      { id: "overheadTricep", min: 8, max: 12 },
      { id: "deadBug", min: 5, max: 8, perSide: true }
    ]
  },
  C: {
    title: "Day C — Full Body (Legs & Core)",
    items: [
      { id: "warmup", type: "check" },
      { id: "stepUp", min: 6, max: 10, perSide: true },
      { id: "benchPress", min: 8, max: 12 },
      { id: "chestSupportedRow", min: 8, max: 12 },
      { id: "bicepCurl", min: 8, max: 12 },
      { id: "woodChop", min: 8, max: 12, perSide: true },
      { id: "birdDog", min: 5, max: 8, perSide: true }
    ]
  }
};
