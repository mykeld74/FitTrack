<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { Chart, registerables, type ChartConfiguration } from 'chart.js';

	// Register all Chart.js components
	Chart.register(...registerables);

	interface WeightDataPoint {
		date: string;
		kg: number;
		lbs: number;
	}

	interface Props {
		weightData: WeightDataPoint[];
		unit?: 'kg' | 'lbs';
	}

	let { weightData, unit = 'kg' }: Props = $props();

	let containerElement: HTMLDivElement;
	let canvasElement: HTMLCanvasElement;
	let chartInstance: Chart | null = null;

	const chartData = $derived({
		labels: weightData.map((d) => new Date(d.date).toLocaleDateString()),
		datasets: [
			{
				label: `Weight (${unit === 'kg' ? 'kg' : 'lbs'})`,
				data: weightData.map((d) =>
					unit === 'kg' ? parseFloat(d.kg.toString()) : parseFloat(d.lbs.toString())
				),
				borderColor: 'rgb(56, 189, 248)',
				backgroundColor: 'rgba(56, 189, 248, 0.15)',
				fill: true,
				tension: 0.4,
				pointRadius: 4,
				pointHoverRadius: 6
			}
		]
	});

	const chartOptions = $derived({
		responsive: true,
		maintainAspectRatio: false,
		color: '#94a3b8',
		plugins: {
			legend: {
				display: true,
				position: 'top',
				labels: { color: '#94a3b8' }
			},
			tooltip: {
				mode: 'index',
				intersect: false,
				backgroundColor: '#1e293b',
				titleColor: '#f1f5f9',
				bodyColor: '#94a3b8',
				borderColor: '#334155',
				borderWidth: 1
			},
			title: {
				display: true,
				text: 'Weight Over Time',
				color: '#94a3b8'
			}
		},
		scales: {
			y: {
				beginAtZero: false,
				grid: { color: 'rgba(148, 163, 184, 0.15)' },
				ticks: { color: '#94a3b8' },
				title: {
					display: true,
					text: `Weight (${unit === 'kg' ? 'kg' : 'lbs'})`,
					color: '#94a3b8'
				}
			},
			x: {
				grid: { color: 'rgba(148, 163, 184, 0.15)' },
				ticks: { color: '#94a3b8' },
				title: {
					display: true,
					text: 'Date',
					color: '#94a3b8'
				}
			}
		}
	});

	onMount(() => {
		if (!canvasElement) return;

		const config: ChartConfiguration<'line'> = {
			type: 'line',
			data: chartData,
			options: chartOptions
		};

		chartInstance = new Chart(canvasElement, config);

		const resizeObserver =
			containerElement &&
			new ResizeObserver(() => {
				chartInstance?.resize();
			});
		if (resizeObserver && containerElement) resizeObserver.observe(containerElement);

		return () => {
			resizeObserver?.disconnect();
			if (chartInstance) {
				chartInstance.destroy();
				chartInstance = null;
			}
		};
	});

	$effect(() => {
		if (chartInstance) {
			chartInstance.data = chartData;
			chartInstance.options = chartOptions;
			chartInstance.update();
		}
	});

	onDestroy(() => {
		if (chartInstance) {
			chartInstance.destroy();
			chartInstance = null;
		}
	});
</script>

<div class="chart-container" bind:this={containerElement}>
	<canvas bind:this={canvasElement}></canvas>
</div>

<style>
	.chart-container {
		position: relative;
		height: 400px;
		width: 100%;
	}
</style>
