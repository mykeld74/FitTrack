import { json } from '@sveltejs/kit';
import { getOAuth2Client } from '$lib/server/googleFit/auth';
import { fetchAllFromGoogleFit } from '$lib/server/googleFit/fetchData';
import { decrypt, encrypt } from '$lib/server/crypto';
import { rateLimit } from '$lib/server/rateLimit';
import { db } from '$lib/server/db';
import { googleFitTokens } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import {
	upsertDailyActivity,
	insertWorkouts,
	insertWeightEntries,
	insertActivitySegments,
	insertBmrEntries,
	insertExerciseSets
} from '$lib/server/db/sync';
import { getLatestSyncDate } from '$lib/server/db/queries';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ getClientAddress }) => {
	const ip = getClientAddress();
	const { allowed, retryAfterMs } = rateLimit(ip, { maxRequests: 5, windowMs: 60_000 });
	if (!allowed) {
		return json(
			{ success: false, error: 'Too many requests. Try again later.' },
			{
				status: 429,
				headers: { 'Retry-After': String(Math.ceil(retryAfterMs / 1000)) }
			}
		);
	}

	try {
		const [tokenRow] = await db.select().from(googleFitTokens).limit(1);
		if (!tokenRow) {
			return json(
				{ success: false, error: 'Not connected to Google Fit. Connect first.' },
				{ status: 400 }
			);
		}

		const tokens = {
			accessToken: decrypt(tokenRow.accessToken),
			refreshToken: tokenRow.refreshToken ? decrypt(tokenRow.refreshToken) : null,
			expiryDate: new Date(tokenRow.expiryDate)
		};

		const oauth2Client = getOAuth2Client();

		// Incremental sync: fetch from 2 days before the latest data, not the full year
		let syncStartDate: Date | undefined;
		const latestDate = await getLatestSyncDate();
		if (latestDate) {
			syncStartDate = new Date(latestDate);
			syncStartDate.setDate(syncStartDate.getDate() - 2);
		}

		const {
			dailyActivity,
			workouts,
			weight,
			activitySegments,
			bmrEntries,
			exerciseSets,
			updatedTokens
		} = await fetchAllFromGoogleFit(oauth2Client, tokens, 365, syncStartDate);

		// Persist refreshed tokens if we got new ones
		if (updatedTokens) {
			await db
				.update(googleFitTokens)
				.set({
					accessToken: encrypt(updatedTokens.accessToken),
					refreshToken: updatedTokens.refreshToken
						? encrypt(updatedTokens.refreshToken)
						: null,
					expiryDate: updatedTokens.expiryDate,
					updatedAt: new Date()
				})
				.where(eq(googleFitTokens.id, tokenRow.id));
		}

		const [activityCount, workoutCount, weightCount, segmentCount, bmrCount, exerciseCount] =
			await Promise.all([
				upsertDailyActivity(dailyActivity),
				insertWorkouts(workouts),
				insertWeightEntries(weight),
				insertActivitySegments(activitySegments),
				insertBmrEntries(bmrEntries),
				insertExerciseSets(exerciseSets)
			]);

		return json({
			success: true,
			synced: {
				dailyActivity: activityCount,
				workouts: workoutCount,
				weight: weightCount,
				activitySegments: segmentCount,
				bmrEntries: bmrCount,
				exerciseSets: exerciseCount
			}
		});
	} catch (err) {
		console.error('Google Fit sync error:', err);
		return json(
			{ success: false, error: 'An error occurred during sync. Please try again.' },
			{ status: 500 }
		);
	}
};
