import { fitness_v1, fitness } from '@googleapis/fitness';
import { OAuth2Client } from 'google-auth-library';
import type { TokenRow } from './types';

// Map Google Fit activity type IDs to human-readable names
const ACTIVITY_TYPE_MAP: Record<number, string> = {
	0: 'In vehicle',
	1: 'Biking',
	3: 'Still',
	4: 'Unknown',
	5: 'Tilting',
	7: 'Walking',
	8: 'Running',
	9: 'Aerobics',
	10: 'Badminton',
	11: 'Baseball',
	12: 'Basketball',
	13: 'Biathlon',
	14: 'Handbiking',
	15: 'Mountain biking',
	16: 'Road biking',
	17: 'Spinning',
	18: 'Stationary biking',
	19: 'Utility biking',
	20: 'Boxing',
	21: 'Calisthenics',
	22: 'Circuit Training',
	23: 'Cricket',
	24: 'Dancing',
	25: 'Elliptical',
	26: 'Fencing',
	27: 'Football (American)',
	28: 'Football (Australian)',
	29: 'Football (Soccer)',
	30: 'Frisbee',
	31: 'Gardening',
	32: 'Golf',
	33: 'Gymnastics',
	34: 'Handball',
	35: 'Hiking',
	36: 'Hockey',
	37: 'Horseback riding',
	38: 'Housework',
	39: 'Jumping rope',
	40: 'Kayaking',
	41: 'Kettlebell training',
	42: 'Kickboxing',
	43: 'Kitesurfing',
	44: 'Martial arts',
	45: 'Meditation',
	46: 'Mixed martial arts',
	47: 'P90X exercises',
	48: 'Paragliding',
	49: 'Pilates',
	50: 'Polo',
	51: 'Racquetball',
	52: 'Rock climbing',
	53: 'Rowing',
	54: 'Rowing machine',
	55: 'Rugby',
	56: 'Jogging',
	57: 'Running on sand',
	58: 'Running (treadmill)',
	59: 'Sailing',
	60: 'Scuba diving',
	61: 'Skateboarding',
	62: 'Skating',
	63: 'Cross skating',
	64: 'Inline skating',
	65: 'Skiing',
	66: 'Back-country skiing',
	67: 'Cross-country skiing',
	68: 'Downhill skiing',
	69: 'Kite skiing',
	70: 'Roller skiing',
	71: 'Sledding',
	73: 'Snowboarding',
	74: 'Snowmobile',
	75: 'Snowshoeing',
	76: 'Squash',
	77: 'Stair climbing',
	78: 'Stair-climbing machine',
	79: 'Stand-up paddleboarding',
	80: 'Strength training',
	81: 'Surfing',
	82: 'Swimming',
	83: 'Swimming (pool)',
	84: 'Swimming (open water)',
	85: 'Table tennis',
	86: 'Team sports',
	87: 'Tennis',
	88: 'Treadmill',
	89: 'Volleyball',
	90: 'Volleyball (beach)',
	91: 'Volleyball (indoor)',
	92: 'Wakeboarding',
	93: 'Walking (fitness)',
	94: 'Nordic walking',
	95: 'Walking (treadmill)',
	96: 'Water polo',
	97: 'Weightlifting',
	98: 'Wheelchair',
	99: 'Windsurfing',
	100: 'Yoga',
	101: 'Zumba',
	102: 'Diving',
	103: 'Ergometer',
	104: 'Ice skating',
	105: 'Indoor skating',
	106: 'Curling',
	108: 'Other',
	113: 'Crossfit',
	114: 'HIIT',
	115: 'Interval Training',
	116: 'Walking (stroller)',
	117: 'Elevator',
	118: 'Escalator',
	119: 'Archery',
	120: 'Softball',
	122: 'Guided Breathing'
};

export function activityTypeToName(activityType: number): string {
	return ACTIVITY_TYPE_MAP[activityType] ?? 'Other';
}

// Format activity.exercise type (e.g. "curl.bicep" -> "Bicep Curl")
export function formatExerciseType(value: string | number): string {
	if (typeof value === 'number') {
		return String(value);
	}
	// REST uses "curl.bicep", "deadlift" - convert to title case
	return value
		.replace(/\./g, ' ')
		.replace(/\b\w/g, (c) => c.toUpperCase());
}

const RESISTANCE_TYPE_MAP: Record<number, string> = {
	0: 'Unknown',
	1: 'Barbell',
	2: 'Cable',
	3: 'Dumbbell',
	4: 'Kettlebell',
	5: 'Machine',
	6: 'Body'
};

export function resistanceTypeToName(type: number): string {
	return RESISTANCE_TYPE_MAP[type] ?? 'Unknown';
}

export function createFitnessClient(oauth2Client: OAuth2Client): fitness_v1.Fitness {
	return fitness({
		version: 'v1',
		auth: oauth2Client
	});
}

export async function getAuthenticatedClient(
	oauth2Client: OAuth2Client,
	tokens: TokenRow
): Promise<{ fitness: fitness_v1.Fitness; updatedTokens: TokenRow | null }> {
	oauth2Client.setCredentials({
		access_token: tokens.accessToken,
		refresh_token: tokens.refreshToken ?? undefined,
		expiry_date: tokens.expiryDate.getTime()
	});

	let updatedTokens: TokenRow | null = null;

	// Refresh if expired or expiring soon (within 5 min)
	const now = Date.now();
	const expiry = tokens.expiryDate.getTime();
	if (expiry - now < 5 * 60 * 1000 && tokens.refreshToken) {
		const { credentials } = await oauth2Client.refreshAccessToken();
		if (credentials.access_token) {
			updatedTokens = {
				accessToken: credentials.access_token,
				refreshToken: credentials.refresh_token ?? tokens.refreshToken,
				expiryDate: credentials.expiry_date
					? new Date(credentials.expiry_date)
					: new Date(Date.now() + 3600 * 1000)
			};
			oauth2Client.setCredentials(credentials);
		}
	}

	return {
		fitness: createFitnessClient(oauth2Client),
		updatedTokens
	};
}
