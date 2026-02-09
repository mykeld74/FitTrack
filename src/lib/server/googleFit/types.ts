export type TokenRow = {
	accessToken: string;
	refreshToken: string | null;
	expiryDate: Date;
};

export type DailyActivityFromFit = {
	date: string;
	steps: number;
	activeCalories: number;
	moveMinutes: number;
};

export type WorkoutFromFit = {
	date: string;
	workoutType: string;
	durationMinutes: number;
	caloriesBurned: number;
	startTime: string;
	endTime: string;
};

export type WeightFromFit = {
	date: string;
	time: string;
	kg: number;
	lbs: number;
};

export type ActivitySegmentFromFit = {
	date: string;
	activityType: string;
	startTime: string;
	endTime: string;
	durationMinutes: number;
};

export type BmrFromFit = {
	date: string;
	time: string;
	bmr: number;
};

export type ExerciseSetFromFit = {
	date: string;
	exerciseType: string;
	startTime: string;
	endTime: string;
	repetitions?: number;
	resistanceType?: string;
	resistanceKg?: number;
	durationMs?: number;
};
