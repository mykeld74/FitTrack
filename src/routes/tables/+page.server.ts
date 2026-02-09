import {
	getWeightEntries,
	getDailyActivity,
	getWorkouts,
	getActivitySegments,
	getBmrEntries,
	getExerciseSets
} from '$lib/server/db/queries';
import type { PageServerLoad } from './$types';

function normalizeWorkoutType(type: string): string {
	const normalized = type.trim();
	if (normalized.toLowerCase() === 'circuit training') return 'Circuit Training';
	if (normalized.toLowerCase() === 'other workout' || normalized.toLowerCase() === 'other') {
		return 'Other';
	}
	return normalized;
}

export type TableRow = {
	date: string;
	weightKg: number | null;
	weightLbs: number | null;
	steps: number | null;
	activeCalories: number | null;
	moveMinutes: number | null;
	workoutCount: number;
	workoutTypes: string;
	totalWorkoutMinutes: number;
	totalWorkoutCalories: number;
};

function getDefaultDateRange(): { start: string; end: string } {
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	const end = today.toISOString().split('T')[0];
	const start = new Date(today);
	start.setFullYear(start.getFullYear() - 1);
	start.setHours(0, 0, 0, 0);
	return { start: start.toISOString().split('T')[0], end };
}

export const load: PageServerLoad = async () => {
	try {
		const [weightEntries, activityData, workoutData, segments, bmr, exercises] =
			await Promise.all([
				getWeightEntries(),
				getDailyActivity(),
				getWorkouts(),
				getActivitySegments(),
				getBmrEntries(),
				getExerciseSets()
			]);

		const weightByDate = new Map(
			weightEntries.map((entry) => [
				entry.date,
				{ kg: parseFloat(entry.kg.toString()), lbs: parseFloat(entry.lbs.toString()) }
			])
		);

		const activityByDate = new Map(
			activityData.map((entry) => [
				entry.date,
				{
					steps: entry.steps,
					activeCalories: entry.activeCalories,
					moveMinutes: (entry as { moveMinutes?: number }).moveMinutes ?? null
				}
			])
		);

		// Aggregate workouts by date
		const workoutsByDate = new Map<
			string,
			{ count: number; types: string[]; totalMinutes: number; totalCalories: number }
		>();
		for (const entry of workoutData) {
			const date = entry.date;
			const normalized = normalizeWorkoutType(entry.workoutType);
			const existing = workoutsByDate.get(date) ?? {
				count: 0,
				types: [],
				totalMinutes: 0,
				totalCalories: 0
			};
			existing.count += 1;
			if (!existing.types.includes(normalized)) existing.types.push(normalized);
			existing.totalMinutes += entry.durationMinutes;
			existing.totalCalories += entry.caloriesBurned;
			workoutsByDate.set(date, existing);
		}

		const allDates = new Set<string>([
			...weightByDate.keys(),
			...activityByDate.keys(),
			...workoutsByDate.keys()
		]);
		const sortedDates = [...allDates].sort((a, b) => (b < a ? -1 : b > a ? 1 : 0));

		const tableData: TableRow[] = sortedDates.map((date) => {
			const weight = weightByDate.get(date);
			const activity = activityByDate.get(date);
			const workouts = workoutsByDate.get(date);
			return {
				date,
				weightKg: weight?.kg ?? null,
				weightLbs: weight?.lbs ?? null,
				steps: activity?.steps ?? null,
				activeCalories: activity?.activeCalories ?? null,
				moveMinutes: activity?.moveMinutes ?? null,
				workoutCount: workouts?.count ?? 0,
				workoutTypes: workouts?.types.join(', ') ?? '',
				totalWorkoutMinutes: workouts?.totalMinutes ?? 0,
				totalWorkoutCalories: workouts?.totalCalories ?? 0
			};
		});

		const defaultRange = getDefaultDateRange();

		return {
			tableData,
			activitySegments: segments,
			bmrEntries: bmr,
			exerciseSets: exercises,
			defaultStart: defaultRange.start,
			defaultEnd: defaultRange.end
		};
	} catch (error) {
		console.error('Error loading tables data:', error);
		const defaultRange = getDefaultDateRange();
		return {
			tableData: [],
			activitySegments: [],
			bmrEntries: [],
			exerciseSets: [],
			defaultStart: defaultRange.start,
			defaultEnd: defaultRange.end
		};
	}
};
