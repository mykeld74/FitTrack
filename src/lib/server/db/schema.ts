import {
	pgTable,
	serial,
	integer,
	date,
	time,
	timestamp,
	varchar,
	decimal,
	index,
	uniqueIndex
} from 'drizzle-orm/pg-core';

// Daily activity tracking (steps, calories, move minutes)
export const dailyActivity = pgTable(
	'daily_activity',
	{
		id: serial('id').primaryKey(),
		date: date('date').notNull(),
		steps: integer('steps').notNull().default(0),
		activeCalories: integer('active_calories').notNull().default(0),
		moveMinutes: integer('move_minutes').notNull().default(0),
		createdAt: timestamp('created_at').defaultNow().notNull(),
		updatedAt: timestamp('updated_at').defaultNow().notNull()
	},
	(table) => ({
		dateIdx: index('daily_activity_date_idx').on(table.date),
		dateUnique: uniqueIndex('daily_activity_date_unique').on(table.date) // One entry per day
	})
);

// Workout tracking
export const workouts = pgTable(
	'workouts',
	{
		id: serial('id').primaryKey(),
		date: date('date').notNull(),
		workoutType: varchar('workout_type', { length: 100 }).notNull(), // e.g., "Running", "Weight Training", "Yoga"
		durationMinutes: integer('duration_minutes').notNull(),
		caloriesBurned: integer('calories_burned').notNull(),
		startTime: time('start_time').notNull(),
		endTime: time('end_time').notNull(),
		createdAt: timestamp('created_at').defaultNow().notNull(),
		updatedAt: timestamp('updated_at').defaultNow().notNull()
	},
	(table) => ({
		dateIdx: index('workouts_date_idx').on(table.date),
		workoutTypeIdx: index('workouts_type_idx').on(table.workoutType),
		uniqueWorkout: uniqueIndex('workouts_unique').on(
			table.date,
			table.workoutType,
			table.startTime,
			table.endTime
		)
	})
);

// Google Fit OAuth tokens (single-user; one row stores the connection)
export const googleFitTokens = pgTable('google_fit_tokens', {
	id: serial('id').primaryKey(),
	accessToken: varchar('access_token', { length: 4096 }).notNull(),
	refreshToken: varchar('refresh_token', { length: 1024 }),
	expiryDate: timestamp('expiry_date').notNull(),
	createdAt: timestamp('created_at').defaultNow().notNull(),
	updatedAt: timestamp('updated_at').defaultNow().notNull()
});

// Activity segments (walking, running, etc. over time)
export const activitySegments = pgTable(
	'activity_segments',
	{
		id: serial('id').primaryKey(),
		date: date('date').notNull(),
		activityType: varchar('activity_type', { length: 100 }).notNull(),
		startTime: time('start_time').notNull(),
		endTime: time('end_time').notNull(),
		durationMinutes: integer('duration_minutes').notNull(),
		createdAt: timestamp('created_at').defaultNow().notNull(),
		updatedAt: timestamp('updated_at').defaultNow().notNull()
	},
	(table) => ({
		dateIdx: index('activity_segments_date_idx').on(table.date),
		uniqueSegment: uniqueIndex('activity_segments_unique').on(
			table.date,
			table.activityType,
			table.startTime,
			table.endTime
		)
	})
);

// Basal metabolic rate (kcal/day at rest)
export const bmrEntries = pgTable(
	'bmr_entries',
	{
		id: serial('id').primaryKey(),
		date: date('date').notNull(),
		time: time('time').notNull(),
		bmr: decimal('bmr', { precision: 6, scale: 2 }).notNull(),
		createdAt: timestamp('created_at').defaultNow().notNull(),
		updatedAt: timestamp('updated_at').defaultNow().notNull()
	},
	(table) => ({
		dateIdx: index('bmr_entries_date_idx').on(table.date),
		uniqueBmr: uniqueIndex('bmr_entries_unique').on(table.date, table.time)
	})
);

// Detailed exercise sets (reps, resistance, etc.)
export const exerciseSets = pgTable(
	'exercise_sets',
	{
		id: serial('id').primaryKey(),
		date: date('date').notNull(),
		exerciseType: varchar('exercise_type', { length: 100 }).notNull(),
		startTime: time('start_time').notNull(),
		endTime: time('end_time').notNull(),
		repetitions: integer('repetitions'),
		resistanceType: varchar('resistance_type', { length: 50 }),
		resistanceKg: decimal('resistance_kg', { precision: 6, scale: 2 }),
		durationMs: integer('duration_ms'),
		createdAt: timestamp('created_at').defaultNow().notNull(),
		updatedAt: timestamp('updated_at').defaultNow().notNull()
	},
	(table) => ({
		dateIdx: index('exercise_sets_date_idx').on(table.date),
		uniqueExercise: uniqueIndex('exercise_sets_unique').on(
			table.date,
			table.exerciseType,
			table.startTime,
			table.endTime
		)
	})
);

// Weight tracking
export const weightEntries = pgTable(
	'weight_entries',
	{
		id: serial('id').primaryKey(),
		date: date('date').notNull(),
		time: time('time').notNull(),
		kg: decimal('kg', { precision: 5, scale: 2 }).notNull(), // e.g., 75.50
		lbs: decimal('lbs', { precision: 5, scale: 2 }).notNull(), // e.g., 166.50
		createdAt: timestamp('created_at').defaultNow().notNull(),
		updatedAt: timestamp('updated_at').defaultNow().notNull()
	},
	(table) => ({
		dateIdx: index('weight_entries_date_idx').on(table.date),
		uniqueWeight: uniqueIndex('weight_entries_unique').on(table.date, table.time, table.kg)
	})
);
