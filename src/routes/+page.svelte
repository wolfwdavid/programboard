<script lang="ts">
	import { checkProgram } from '#lib/core/plan.ts';
	import { schedule, type Slot } from '#lib/core/schedule.ts';
	import { PROGRAM } from '#lib/data/program.ts';
	import { announce } from '#lib/ui/status.svelte.ts';
	import {
		announcement,
		COLUMNS,
		visibleRows,
		type TaskRow,
		type View
	} from '#lib/ui/task-rows.ts';

	const { problems } = checkProgram(PROGRAM);
	const valid = problems.length === 0;
	const workstreamName = new Map(PROGRAM.workstreams.map(({ id, name }) => [id, name]));

	// A plan with a cycle has no schedule, so it is computed only for a plan that passed.
	const { duration, slots }: { duration: number; slots: Record<string, Slot> } = valid
		? schedule(PROGRAM.tasks)
		: { duration: 0, slots: {} };
	const all: TaskRow[] = valid
		? PROGRAM.tasks.map((task) => ({
				id: task.id,
				name: task.name,
				workstream: workstreamName.get(task.workstream) ?? task.workstream,
				owner: task.owner,
				status: task.status,
				optimistic: task.optimistic,
				likely: task.likely,
				pessimistic: task.pessimistic,
				...slots[task.id]
			}))
		: [];
	const critical = all.filter((row) => row.critical).map((row) => row.id);

	const view: View = $state({ workstream: '', criticalOnly: false, sortKey: 'id', descending: false });
	const shown = $derived(visibleRows(all, view));

	function changed() {
		const label = COLUMNS.find((column) => column.key === view.sortKey)?.label ?? '';
		void announce(announcement(shown.length, all.length, label, view.descending));
	}

	function sortBy(key: keyof TaskRow) {
		view.descending = view.sortKey === key && !view.descending;
		view.sortKey = key;
		changed();
	}

	const cell = (value: TaskRow[keyof TaskRow]) =>
		typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value;

	let form: HTMLFormElement | undefined = $state();
	// Tells the browser tests that the form is live.
	$effect(() => {
		form?.setAttribute('data-ready', '');
	});
</script>

<svelte:head>
	<title>Program plan</title>
</svelte:head>

<h1>Program plan</h1>

<p>
	{PROGRAM.name}: {PROGRAM.tasks.length} tasks in {PROGRAM.workstreams.length} workstreams. Estimates
	are in whole working days.
</p>

<p>All names and data on this page are invented.</p>

{#if !valid}
	<h2>This plan failed validation</h2>
	<ul>
		{#each problems as problem (problem.message)}
			<li>{problem.message}</li>
		{/each}
	</ul>
{:else}
	<p>
		This plan passed validation: no dependency cycle, no task without an owner, and every task leads
		to the finish task {PROGRAM.finishId}.
	</p>

	<p>Using the likely estimates, the plan takes {duration} working days from the start.</p>

	<p id="critical-path">
		{critical.length} tasks have no slack and form the critical path: {critical.join(', ')}.
	</p>

	<p>
		Earliest start and earliest finish are working days counted from the start (day 0). Slack is how
		many working days a task can slip without moving the finish.
	</p>

	<form bind:this={form}>
		<p>
			<label for="workstream">Workstream</label>
			<select
				id="workstream"
				value={view.workstream}
				onchange={(event) => {
					view.workstream = event.currentTarget.value;
					changed();
				}}
			>
				<option value="">All workstreams</option>
				{#each PROGRAM.workstreams as workstream (workstream.id)}
					<option value={workstream.name}>{workstream.name}</option>
				{/each}
			</select>
		</p>
		<p>
			<input
				id="critical-only"
				type="checkbox"
				checked={view.criticalOnly}
				onchange={(event) => {
					view.criticalOnly = event.currentTarget.checked;
					changed();
				}}
			/>
			<label for="critical-only">Only tasks on the critical path</label>
		</p>
	</form>

	<!-- A scrolling region must take focus, or a keyboard user cannot scroll a wide table. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="scroll" role="region" aria-labelledby="tasks-caption" tabindex="0">
		<table>
			<caption id="tasks-caption">Tasks</caption>
			<thead>
				<tr>
					{#each COLUMNS as column (column.key)}
						<th
							scope="col"
							aria-sort={view.sortKey === column.key
								? view.descending
									? 'descending'
									: 'ascending'
								: undefined}
						>
							<button type="button" onclick={() => sortBy(column.key)}>{column.label}</button>
						</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each shown as row (row.id)}
					<tr>
						{#each COLUMNS as column (column.key)}
							{#if column.key === 'id'}
								<th scope="row">{row.id}</th>
							{:else}
								<td>{cell(row[column.key])}</td>
							{/if}
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}
