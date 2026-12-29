<script lang="ts">
	import { checkProgram } from '#lib/core/plan.ts';
	import { PROGRAM } from '#lib/data/program.ts';

	const { problems } = checkProgram(PROGRAM);
	const workstreamName = new Map(PROGRAM.workstreams.map(({ id, name }) => [id, name]));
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

{#if problems.length}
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

	<!-- A scrolling region must take focus, or a keyboard user cannot scroll a wide table. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="scroll" role="region" aria-labelledby="tasks-caption" tabindex="0">
		<table>
			<caption id="tasks-caption">Tasks</caption>
			<thead>
				<tr>
					<th scope="col">Task</th>
					<th scope="col">Name</th>
					<th scope="col">Workstream</th>
					<th scope="col">Owner</th>
					<th scope="col">Status</th>
					<th scope="col">Optimistic</th>
					<th scope="col">Likely</th>
					<th scope="col">Pessimistic</th>
				</tr>
			</thead>
			<tbody>
				{#each PROGRAM.tasks as task (task.id)}
					<tr>
						<th scope="row">{task.id}</th>
						<td>{task.name}</td>
						<td>{workstreamName.get(task.workstream)}</td>
						<td>{task.owner}</td>
						<td>{task.status}</td>
						<td>{task.optimistic}</td>
						<td>{task.likely}</td>
						<td>{task.pessimistic}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}
