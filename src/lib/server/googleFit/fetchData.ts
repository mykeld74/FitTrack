import { OAuth2Client } from 'google-auth-library';
import type { fitness_v1 } from '@googleapis/fitness';
import type { TokenRow } from './types';
import {
	getAuthenticatedClient,
	activityTypeToName,
	formatExerciseType,
	resistanceTypeToName
} from './client';
import type {
	DailyActivityFromFit,
	WorkoutFromFit,
	WeightFromFit,
	ActivitySegmentFromFit,
	BmrFromFit,
	ExerciseSetFromFit
} from './types';

function toDateString(ms: number): string {
	return new Date(ms).toISOString().split('T')[0];
}

function toTimeString(ms: number): string {
	const d = new Date(ms);
	return d.toTimeString().slice(0, 8); // HH:MM:SS
}

// Google Fit API limits aggregate requests to ~90 days per call
const MAX_AGGREGATE_DAYS = 90;
const MAX_AGGREGATE_MS = MAX_AGGREGATE_DAYS * 24 * 60 * 60 * 1000;

export async function fetchDailyActivity(
	fitness: fitness_v1.Fitness,
	startDate: Date,
	endDate: Date
): Promise<DailyActivityFromFit[]> {
	const startMs = startDate.getTime();
	const endMs = endDate.getTime();
	const totalMs = endMs - startMs;

	if (totalMs <= MAX_AGGREGATE_MS) {
		return fetchDailyActivityChunk(fitness, startMs, endMs);
	}

	// Chunk into 90-day requests
	const allResults: DailyActivityFromFit[] = [];
	let chunkStart = startMs;
	while (chunkStart < endMs) {
		const chunkEnd = Math.min(chunkStart + MAX_AGGREGATE_MS, endMs);
		const chunk = await fetchDailyActivityChunk(fitness, chunkStart, chunkEnd);
		allResults.push(...chunk);
		chunkStart = chunkEnd;
	}
	return allResults;
}

// Merge datasource for Move Minutes (avoids "no default datasource" when dataTypeName fails)
const MERGE_ACTIVE_MINUTES =
	'derived:com.google.active_minutes:com.google.android.gms:merge_active_minutes';

async function fetchDailyActivityChunk(
	fitness: fitness_v1.Fitness,
	startMs: number,
	endMs: number
): Promise<DailyActivityFromFit[]> {
	// Steps and calories work reliably with dataTypeName
	const res = await fitness.users.dataset.aggregate(
		{
			userId: 'me',
			requestBody: {
				aggregateBy: [
					{ dataTypeName: 'com.google.step_count.delta' },
					{ dataTypeName: 'com.google.calories.expended' }
				],
				bucketByTime: {
					durationMillis: '86400000',
					period: { type: 'day', value: 1, timeZoneId: 'UTC' }
				},
				startTimeMillis: String(startMs),
				endTimeMillis: String(endMs)
			}
		},
		{}
	);

	// Fetch Move Minutes separately via merge datasource (more reliable than dataTypeName)
	let moveMinutesByDate: Record<string, number> = {};
	try {
		const mmRes = await fitness.users.dataset.aggregate(
			{
				userId: 'me',
				requestBody: {
					aggregateBy: [
						{
							dataTypeName: 'com.google.active_minutes',
							dataSourceId: MERGE_ACTIVE_MINUTES
						}
					],
					bucketByTime: {
						durationMillis: '86400000',
						period: { type: 'day', value: 1, timeZoneId: 'UTC' }
					},
					startTimeMillis: String(startMs),
					endTimeMillis: String(endMs)
				}
			},
			{}
		);
		for (const bucket of mmRes.data?.bucket ?? []) {
			const startTime = bucket.startTimeMillis ?? 0;
			const date = toDateString(Number(startTime));
			let durationMs = 0;
			for (const dataset of bucket.dataset ?? []) {
				for (const dp of dataset.point ?? []) {
					for (const v of dp.value ?? []) {
						if (v.intVal != null) durationMs += Number(v.intVal) || 0;
					}
				}
			}
			if (durationMs > 0) {
				moveMinutesByDate[date] = Math.round(durationMs / 60000); // duration is in ms per docs
			}
		}
	} catch {
		// No merge datasource (e.g. iPhone); move minutes stay 0
	}

	const result: DailyActivityFromFit[] = [];
	const buckets = res.data?.bucket ?? [];
	const DATASET_STEPS = 0;
	const DATASET_CALORIES = 1;

	for (const bucket of buckets) {
		const startTime = bucket.startTimeMillis ?? 0;
		const date = toDateString(Number(startTime));

		let steps = 0;
		let activeCalories = 0;

		const datasets = bucket.dataset ?? [];
		for (let i = 0; i < datasets.length; i++) {
			const dataset = datasets[i];
			for (const dp of dataset.point ?? []) {
				for (const v of dp.value ?? []) {
					if (i === DATASET_STEPS && v.intVal != null) {
						steps += Number(v.intVal) || 0;
					} else if (i === DATASET_CALORIES && v.fpVal != null) {
						activeCalories += Number(v.fpVal) || 0;
					}
				}
			}
		}

		const moveMinutes = moveMinutesByDate[date] ?? 0;
		if (steps > 0 || activeCalories > 0 || moveMinutes > 0) {
			result.push({
				date,
				steps,
				activeCalories: Math.round(activeCalories),
				moveMinutes
			});
		}
	}

	// Add days that have only move minutes (no steps/calories bucket)
	for (const [date, moveMinutes] of Object.entries(moveMinutesByDate)) {
		if (!result.some((r) => r.date === date)) {
			result.push({
				date,
				steps: 0,
				activeCalories: 0,
				moveMinutes
			});
		}
	}

	return result;
}

export async function fetchSessions(
	fitness: fitness_v1.Fitness,
	startDate: Date,
	endDate: Date
): Promise<WorkoutFromFit[]> {
	const startRfc = startDate.toISOString();
	const endRfc = endDate.toISOString();

	const res = await fitness.users.sessions.list(
		{
			userId: 'me',
			startTime: startRfc,
			endTime: endRfc
		},
		{}
	);

	const sessions = res.data?.session ?? [];
	const result: WorkoutFromFit[] = [];

	for (const session of sessions) {
		const startMs = Number(session.startTimeMillis ?? 0);
		const endMs = Number(session.endTimeMillis ?? 0);
		const durationMs = endMs - startMs;
		const durationMinutes = Math.round(durationMs / 60000);

		// Skip very short sessions (< 1 min)
		if (durationMinutes < 1) continue;

		const activityType = session.activityType ?? 108; // 108 = Other
		const workoutType = session.name ?? activityTypeToName(activityType);
		const date = toDateString(startMs);
		const startTime = toTimeString(startMs);
		const endTime = toTimeString(endMs);

		// Estimate calories: ~5-8 cal/min for moderate activity; use 6 as default
		const caloriesBurned = Math.round(durationMinutes * 6);

		result.push({
			date,
			workoutType,
			durationMinutes,
			caloriesBurned,
			startTime,
			endTime
		});
	}

	return result;
}

export async function fetchWeight(
	fitness: fitness_v1.Fitness,
	startDate: Date,
	endDate: Date
): Promise<WeightFromFit[]> {
	// List data sources for weight
	const sourcesRes = await fitness.users.dataSources.list(
		{
			userId: 'me',
			dataTypeName: ['com.google.weight']
		},
		{}
	);

	const sources = sourcesRes.data?.dataSource ?? [];
	if (sources.length === 0) return [];

	const result: WeightFromFit[] = [];
	const startMs = startDate.getTime();
	const endMs = endDate.getTime();

	for (const source of sources) {
		const dsId = source.dataStreamId ?? '';
		const startNs = Math.floor(startMs * 1e6);
		const endNs = Math.floor(endMs * 1e6);
		const datasetId = `${startNs}-${endNs}`;

		try {
			const dataRes = await fitness.users.dataSources.datasets.get(
				{
					userId: 'me',
					dataSourceId: dsId,
					datasetId
				},
				{}
			);

			for (const dp of dataRes.data?.point ?? []) {
				const endTimeNs = dp.endTimeNanos ?? '0';
				const endMsVal = Math.floor(Number(endTimeNs) / 1e6);
				const kg = Number(dp.value?.[0]?.fpVal ?? 0);
				if (kg <= 0) continue;

				const lbs = kg * 2.20462;
				result.push({
					date: toDateString(endMsVal),
					time: toTimeString(endMsVal),
					kg: Math.round(kg * 100) / 100,
					lbs: Math.round(lbs * 100) / 100
				});
			}
		} catch {
			// Dataset might not exist for this source
		}
	}

	return result;
}

export async function fetchActivitySegments(
	fitness: fitness_v1.Fitness,
	startDate: Date,
	endDate: Date
): Promise<ActivitySegmentFromFit[]> {
	const startMs = startDate.getTime();
	const endMs = endDate.getTime();
	const totalMs = endMs - startMs;

	const allResults: ActivitySegmentFromFit[] = [];
	let chunkStart = startMs;

	while (chunkStart < endMs) {
		const chunkEnd = Math.min(chunkStart + MAX_AGGREGATE_MS, endMs);
		const res = await fitness.users.dataset.aggregate(
			{
				userId: 'me',
				requestBody: {
					aggregateBy: [{ dataTypeName: 'com.google.activity.segment' }],
					bucketByActivitySegment: { minDurationMillis: '60000' },
					startTimeMillis: String(chunkStart),
					endTimeMillis: String(chunkEnd)
				}
			},
			{}
		);

		const buckets = res.data?.bucket ?? [];
		for (const bucket of buckets) {
			const startTimeMs = Number(bucket.startTimeMillis ?? 0);
			const endTimeMs = Number(bucket.endTimeMillis ?? 0);
			const durationMs = endTimeMs - startTimeMs;
			const activityType = bucket.activity ?? 4;
			const activityName = activityTypeToName(Number(activityType));

			allResults.push({
				date: toDateString(startTimeMs),
				activityType: activityName,
				startTime: toTimeString(startTimeMs),
				endTime: toTimeString(endTimeMs),
				durationMinutes: Math.round(durationMs / 60000)
			});
		}
		chunkStart = chunkEnd;
	}
	return allResults;
}

export async function fetchBmr(
	fitness: fitness_v1.Fitness,
	startDate: Date,
	endDate: Date
): Promise<BmrFromFit[]> {
	const startMs = startDate.getTime();
	const endMs = endDate.getTime();
	const totalMs = endMs - startMs;

	const allResults: BmrFromFit[] = [];
	let chunkStart = startMs;

	while (chunkStart < endMs) {
		const chunkEnd = Math.min(chunkStart + MAX_AGGREGATE_MS, endMs);
		const res = await fitness.users.dataset.aggregate(
			{
				userId: 'me',
				requestBody: {
					aggregateBy: [{ dataTypeName: 'com.google.calories.bmr' }],
					bucketByTime: {
						durationMillis: '86400000',
						period: { type: 'day', value: 1, timeZoneId: 'UTC' }
					},
					startTimeMillis: String(chunkStart),
					endTimeMillis: String(chunkEnd)
				}
			},
			{}
		);

		const buckets = res.data?.bucket ?? [];
		for (const bucket of buckets) {
			const startTimeMs = Number(bucket.startTimeMillis ?? 0);
			for (const dataset of bucket.dataset ?? []) {
				for (const dp of dataset.point ?? []) {
					const endTimeNs = dp.endTimeNanos ?? '0';
					const endMsVal = Math.floor(Number(endTimeNs) / 1e6);
					const bmr = Number(dp.value?.[0]?.fpVal ?? 0);
					if (bmr <= 0) continue;

					allResults.push({
						date: toDateString(endMsVal),
						time: toTimeString(endMsVal),
						bmr: Math.round(bmr * 100) / 100
					});
				}
			}
		}
		chunkStart = chunkEnd;
	}
	return allResults;
}

export async function fetchExerciseSets(
	fitness: fitness_v1.Fitness,
	startDate: Date,
	endDate: Date
): Promise<ExerciseSetFromFit[]> {
	const startMs = startDate.getTime();
	const endMs = endDate.getTime();

	const allResults: ExerciseSetFromFit[] = [];
	let chunkStart = startMs;

	while (chunkStart < endMs) {
		const chunkEnd = Math.min(chunkStart + MAX_AGGREGATE_MS, endMs);
		const res = await fitness.users.dataset.aggregate(
			{
				userId: 'me',
				requestBody: {
					aggregateBy: [{ dataTypeName: 'com.google.activity.exercise' }],
					bucketByTime: {
						durationMillis: '86400000',
						period: { type: 'day', value: 1, timeZoneId: 'UTC' }
					},
					startTimeMillis: String(chunkStart),
					endTimeMillis: String(chunkEnd)
				}
			},
			{}
		);

		const buckets = res.data?.bucket ?? [];
		for (const bucket of buckets) {
			for (const dataset of bucket.dataset ?? []) {
				for (const dp of dataset.point ?? []) {
					const startTimeNs = dp.startTimeNanos ?? '0';
					const endTimeNs = dp.endTimeNanos ?? '0';
					const startMsVal = Math.floor(Number(startTimeNs) / 1e6);
					const endMsVal = Math.floor(Number(endTimeNs) / 1e6);
					const vals = dp.value ?? [];

					// Order: exercise, repetitions, resistance_type, resistance, duration
					const firstVal = vals[0];
					let exerciseType = 'Unknown';
					if (firstVal?.stringVal) {
						exerciseType = formatExerciseType(firstVal.stringVal);
					} else if (firstVal?.intVal != null) {
						exerciseType = activityTypeToName(Number(firstVal.intVal));
					}
					const reps = vals[1]?.intVal != null ? Number(vals[1].intVal) : undefined;
					const resistanceTypeNum = vals[2]?.intVal != null ? Number(vals[2].intVal) : undefined;
					const resistanceType = resistanceTypeNum != null ? resistanceTypeToName(resistanceTypeNum) : undefined;
					const resistanceKg = vals[3]?.fpVal != null ? Number(vals[3].fpVal) : undefined;
					const durationMsVal = vals[4]?.intVal != null ? Number(vals[4].intVal) : undefined;

					allResults.push({
						date: toDateString(startMsVal),
						exerciseType,
						startTime: toTimeString(startMsVal),
						endTime: toTimeString(endMsVal),
						repetitions: reps,
						resistanceType,
						resistanceKg,
						durationMs: durationMsVal
					});
				}
			}
		}
		chunkStart = chunkEnd;
	}
	return allResults;
}

export async function fetchAllFromGoogleFit(
	oauth2Client: OAuth2Client,
	tokens: TokenRow,
	daysBack = 365,
	customStartDate?: Date
): Promise<{
	dailyActivity: DailyActivityFromFit[];
	workouts: WorkoutFromFit[];
	weight: WeightFromFit[];
	activitySegments: ActivitySegmentFromFit[];
	bmrEntries: BmrFromFit[];
	exerciseSets: ExerciseSetFromFit[];
	updatedTokens: TokenRow | null;
}> {
	const endDate = new Date();
	endDate.setHours(23, 59, 59, 999);
	const startDate = customStartDate ?? new Date();
	if (!customStartDate) {
		startDate.setDate(startDate.getDate() - daysBack);
	}
	startDate.setHours(0, 0, 0, 0);

	const { fitness, updatedTokens } = await getAuthenticatedClient(oauth2Client, tokens);

	// Core data types (required for sync)
	const [dailyActivity, workouts, weight] = await Promise.all([
		fetchDailyActivity(fitness, startDate, endDate),
		fetchSessions(fitness, startDate, endDate),
		fetchWeight(fitness, startDate, endDate)
	]);

	// Optional data types – may have no datasource for many users (BMR, segments, exercise)
	const [activitySegments, bmrEntries, exerciseSets] = await Promise.all([
		fetchActivitySegments(fitness, startDate, endDate).catch(() => [] as ActivitySegmentFromFit[]),
		fetchBmr(fitness, startDate, endDate).catch(() => [] as BmrFromFit[]),
		fetchExerciseSets(fitness, startDate, endDate).catch(() => [] as ExerciseSetFromFit[])
	]);

	return {
		dailyActivity,
		workouts,
		weight,
		activitySegments,
		bmrEntries,
		exerciseSets,
		updatedTokens
	};
}
