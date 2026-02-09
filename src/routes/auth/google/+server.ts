import { redirect } from '@sveltejs/kit';
import crypto from 'node:crypto';
import { getAuthUrl } from '$lib/server/googleFit/auth';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ cookies }) => {
	const state = crypto.randomBytes(32).toString('hex');

	cookies.set('oauth_state', state, {
		path: '/',
		httpOnly: true,
		secure: true,
		sameSite: 'lax',
		maxAge: 600
	});

	const authUrl = getAuthUrl(state);
	throw redirect(302, authUrl);
};
