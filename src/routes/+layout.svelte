<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import { page } from '$app/stores';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link
		href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&display=swap"
		rel="stylesheet"
	/>
</svelte:head>

<div class="app">
	<nav class="site-nav" aria-label="Main">
		<a href="/" class:active={$page.url.pathname === '/'}>Dashboard</a>
		<a href="/tables" class:active={$page.url.pathname === '/tables'}>Data tables</a>
	</nav>
	<main>
		{@render children()}
	</main>
</div>

<style>
	.app {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}

	.site-nav {
		display: flex;
		gap: 0.5rem;
		padding: 1rem 2rem;
		background: var(--bg-secondary);
		border-bottom: 1px solid var(--border);
	}

	.site-nav a {
		color: var(--text-secondary);
		text-decoration: none;
		font-size: 0.9375rem;
		font-weight: 500;
		padding: 0.5rem 1rem;
		border-radius: var(--radius-sm);
		transition:
			color 0.2s,
			background 0.2s;
	}

	.site-nav a:hover {
		color: var(--text-primary);
		background: var(--bg-tertiary);
	}

	.site-nav a.active {
		color: var(--accent);
		background: var(--accent-muted);
	}

	main {
		flex: 1;
	}
</style>
