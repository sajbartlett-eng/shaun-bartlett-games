// All tunable numbers live here. Every value is a STARTING PRIOR from docs/rules.md
// (section letters in comments). The learning code updates personal copies of these
// from logged data; it never edits this file.

export const CONFIG = {
  // A. Weekly targets
  weekly: {
    mvpaTargetMin: 240, // moderate-equivalent minutes, range 150 to 300
    mvpaRange: [150, 300] as const,
    vigorousMinuteWeight: 2, // 1 vigorous minute = 2 moderate-equivalent minutes
    vigorousShareTarget: 0.25,
    strengthDaysMin: 2,
    strengthMinutesTarget: [40, 90] as const, // 40 is the floor
    strengthPriorityFromWeekday: 4, // Thursday (Mon=1 ... Sun=7)
    shortfallOfferSnacksFraction: 0.3, // more than 30 percent short by day 5
    shortfallCheckDay: 5,
    plateauWeeksRaiseIntervals: 8,
    noWorkWeekday: 5, // Friday, user can change which days are office, home, gym
    vigorousEffortMin: 7, // effort 7+ counts double (talk test: few words only)
    moderateEffortMin: 3, // effort 3 to 6 counts once (full sentences up to short sentences)
  },

  // B. Resistance dose per muscle
  dose: {
    weeklySetsTarget: 6, // range 4 to 10
    weeklySetsRange: [4, 10] as const,
    minSets: 3,
    minimumEffectiveSets: [1, 4] as const,
    maintenanceFraction: 1 / 3,
    hypertrophyRange: [10, 20] as const,
    fractional: { prime: 1.0, synergist: 0.5, stabiliser: 0 },
    repRange: [6, 20] as const, // up to 30 for light dumbbells
    repRangeLightMax: 30,
    rirDefault: [1, 3] as const,
    rirLastIsolationSet: [0, 1] as const,
    rirLowerBodyNearBasketball: [2, 4] as const,
    restSeconds: { compound: [90, 180], isolation: [60, 120] } as const,
    eccentricSeconds: [2, 3] as const,
    power: { reps: [3, 6] as const, minRir: 4 },
    // Pattern minimums per week (hard sets or exposures)
    patternMinPerWeek: {
      squat_or_lunge: 1,
      hinge: 1,
      push: 2,
      pull: 2,
      pull_horizontal_min: 1,
      carry_or_antirot: 1,
      calf_ankle: 2,
      rotator_cuff: 1,
    },
    // Due score and recovery
    recoveryHoursPrior: {
      upper: 48,
      quads: 72,
      glutes: 72,
      hamstrings: 72,
      calves: 72, // after basketball
    },
    recoveryHoursDefault: 48,
    hardRecoveryFraction: 0.6, // below this fraction, no sets within 0 to 2 RIR
    recoveryLearn: {
      shortenHours: 6,
      shortenIfSorenessAtMost: 3,
      lengthenHours: 12,
      lengthenIfSorenessAtLeast: 6,
      lengthenIfRepDrop: 2,
      floorHours: 24,
      ceilingHours: 120,
    },
  },

  // C. Splitting across the day
  spread: {
    minBoutVigorousMin: 1,
    minBoutModerateMin: 3,
    officeBouts: [3, 6] as const,
    officeBoutMinutes: [2, 8] as const,
    officeEffortCap: 6,
    snackStrengthMaxRir: 3, // snack sets count toward weekly sets only at 3 RIR or closer
    fallbackCompletionRate: 0.6,
    fallbackWindowWeeks: 3,
  },

  // D. Intensity without a heart rate monitor
  intensity: {
    effortFlagMargin: 1, // effort more than 1 point above target on 2 sessions in a row
    effortFlagSessions: 2,
    calibrationWeeks: [4, 6] as const,
    fourByFour: { workMin: 4, restMin: 3, reps: 4, startEffort: 7, targetEffort: 8 },
    thirtyThirty: { workSec: 30, restSec: 30, reps: [10, 20] as const },
    sprint: { reps: [4, 8] as const, workSec: [20, 30] as const, restMin: [2, 4] as const, minAnkleStage: 4 },
    threshold: { reps: [2, 3] as const, workMin: [8, 10] as const, restMin: [2, 3] as const },
    zone2: { chunkMinMin: 10 },
    easyAerobicWeeklyMin: [90, 180] as const,
    vigorousSessionsPerWeek: [1, 2] as const,
    vigorousHardMinutesPerWeek: [15, 30] as const,
    maxHr: { age: 35, formula220: 185, tanaka: 184 }, // only used if a device is added
  },

  // E. Dumbbell-only home training
  home: {
    maxBilateralReps: 30, // above this, substitute a unilateral or tempo variation
    epleyDivisor: 30, // e1RM = load * (1 + (reps + RIR) / 30)
    rirBiasSurpriseReps: 3, // actual beat predicted by 3 or more means he under-rates his effort
    doubleProgressionDropAfterSessions: 2,
    technicalFailureSetEverySessions: 6,
  },

  // F. Ankle rehab
  ankle: {
    stepBackHours: 48,
    stepBackPain: 3, // next-morning pain 3/10 or more
    dailyBlockMin: [5, 10] as const,
    maintenanceTimesPerWeek: [2, 3] as const,
    maintenanceMonthsMin: 6,
    gates: {
      stage1: { walkingPainMax: 2 },
      stage2: { kneeToWallSideDiffCmMax: 2, singleLegCalfRaisesMin: 20, eyesClosedBalanceFractionMin: 0.8 },
      stage3: { painMax: 2, calfRaiseFractionMin: 0.9 },
      stage4: { hopFractionMin: 0.9, sideHopFractionMin: 0.9 },
    },
    norms: { kneeToWallCmHealthyMean: 11, eyesClosedBalanceSecRange: [9, 15] as const },
    jumpContactProgressionPct: [10, 20] as const,
    // Stage needed for each kind of work (rules F)
    sprintCutPlyoMinStage: 3,
  },

  // G. Basketball
  basketball: {
    heavyLowerBlockHoursBeforeGame: 48,
    heavyLowerAfterGameHours: [24, 48] as const,
    powerHoursFromHardCardio: 3,
    gameCountsAs: { vigorousMin: [30, 45] as const, moderateEquivMin: [60, 90] as const, jumpContacts: [100, 200] as const },
    lowerBodyRirOnSwitch: [2, 4] as const,
    twoSessionsWeekBlocksIntervalsAndPlyo: true,
    lowerBodySessionsPerWeekOnSwitch: [1, 2] as const,
  },

  // H. Adaptive logic and autoregulation
  readiness: {
    fixedThresholds: { normalMin: 16, reducedMin: 11 }, // 16+ normal, 11 to 15 reduced, 10 or less swap
    minEntriesForPersonalBaseline: 14,
    rollingWindowDays: 28,
    reducedSetCutPerExercise: 1,
    reducedExtraRir: 1,
  },
  progression: {
    raiseLoadIfRepsAbovePlanBy: 2,
    lowerLoadIfRepsBelowPlanBy: 2,
  },
  deload: {
    durationDays: [5, 7] as const,
    setFraction: 0.5,
    rir: [3, 4] as const,
    triggerWindowDays: [7, 10] as const,
    triggersNeeded: 2,
    e1rmDropPct: 5,
    e1rmDropLiftsNeeded: 2,
    lowReadinessDaysNeeded: 4,
    effortAboveTargetPoints: 1,
    plannedAfterWeeksWithoutDeload: 8,
  },
  missed: {
    returnAfterDays: [7, 13] as const,
    returnSetFraction: 0.75,
    returnExtraRir: 1,
    longReturnAfterDays: 14,
    longReturnSetFraction: 0.6,
    longReturnLoadFraction: 0.9,
    longReturnExtraRir: [1, 2] as const,
  },

  // I. Heat (Perth summer). Heat risk is chosen by the user.
  heat: {
    highCutOutdoorIntervalFraction: 1 / 3,
    coolWindowBeforeHour: 8,
    acclimatisationDays: [7, 14] as const,
    rehydrateLitresPerKg: [1.25, 1.5] as const,
  },

  // K. Athletic benchmarks and trajectory
  benchmarks: {
    intervalWeeks: 6,
    firstTrendWeeks: 4,
    laterTrendWeeks: 8,
    quickCheckIntervalWeeks: 2, // added at his request: regular feedback, not only every 6 weeks
    trendTolerancePct: 3, // a change smaller than this counts as Holding (design choice)
    bigDropPct: 10, // a drop this big prompts "was it a bad day?" before calling it Declining
    durationMin: 15,
    // Ankle stage needed per area (0 to 4)
    minAnkleStage: {
      aerobic_bike: 0,
      aerobic_run: 3,
      strength: 2,
      power: 3,
      speed_agility: 4,
      balance_ankle: 0,
      mobility: 0,
    },
  },

  // Planner constants (not from the research report: practical build choices, tunable)
  planner: {
    defaultSets: 3,
    maxSets: 4,
    workSetSec: 40,
    restCompoundSec: 120,
    restIsolationSec: 75,
    ankleBlockMin: 7,
    ankleBlockMinShort: 5,
    maxStrengthExercises: 8,
    cardioMinMinutes: 10,
    shortSessionMax: 15, // at or below this, one focus only
    snackBoutMinutesDefault: 5,
    defaultRir: 2,
    powerSets: 3,
    startingLoadFraction: 0.5, // of the dumbbell range, first time only
    mixedMinCardioShare: 0.15,
    mixedMaxCardioShare: 0.7,
    gymLoadStepKg: 2.5,
    powerContactTarget7d: 60,
    failureTestEverySessions: 6,
    spreadBoutMax: { office: 8, other: 15 },
    zone2ChunkMin: 10,
    rirToEffort: [10, 9, 8, 7, 6] as const, // index = RIR 0 to 4
  },

  // Learning updates (small, readable, tunable)
  learn: {
    rirBiasAlpha: 0.3, // weight of the newest technical-failure result
    stallWeeksAddSets: [6, 8] as const,
    addSetsOnStall: 2,
    minReadinessForStallRule: 0.5, // share of recent days at or above his mean
    spreadFirstTrendWeeks: 3,
  },

  // Scorecard: how plainly the app says you are slipping (design choice, tunable)
  scorecard: {
    behindFraction: 0.7, // a full week under 70 percent of target is a miss
    failingAfterMissedWeeks: 2, // two missed weeks in a row is failing
    mobilityPerWeekMin: 2,
    minFullWeeksToJudge: 1,
    ankleBlocksPerWeekRehabMin: 5,
  },

  // Storage
  storage: {
    snapshotsKept: 7,
    dbName: 'daily-exercise',
  },

  // Settings defaults
  defaults: {
    basketballSwitch: false, // on a one month break
    heartRateDevice: false,
    heatRisk: 'low' as const,
    ankleStatus: 'unknown' as const, // asked at first need
    timePresets: [10, 20, 30, 45, 60, 90] as const,
  },
} as const;

export type Config = typeof CONFIG;
