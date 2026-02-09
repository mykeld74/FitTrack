interface RateLimitEntry {
	count: number;
	resetTime: number;
}

const store = new Map<string, RateLimitEntry>();

const CLEANUP_INTERVAL = 60_000;
let lastCleanup = Date.now();

function cleanup() {
	const now = Date.now();
	if (now - lastCleanup < CLEANUP_INTERVAL) return;
	lastCleanup = now;
	for (const [key, entry] of store) {
		if (now > entry.resetTime) {
			store.delete(key);
		}
	}
}

export function rateLimit(
	ip: string,
	{ maxRequests = 10, windowMs = 60_000 }: { maxRequests?: number; windowMs?: number } = {}
): { allowed: boolean; retryAfterMs: number } {
	cleanup();
	const now = Date.now();
	const entry = store.get(ip);

	if (!entry || now > entry.resetTime) {
		store.set(ip, { count: 1, resetTime: now + windowMs });
		return { allowed: true, retryAfterMs: 0 };
	}

	entry.count++;
	if (entry.count > maxRequests) {
		const retryAfterMs = entry.resetTime - now;
		return { allowed: false, retryAfterMs };
	}

	return { allowed: true, retryAfterMs: 0 };
}
