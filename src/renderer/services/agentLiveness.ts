/**
 * @file agentLiveness.ts
 * @description Renderer twin of `AGENT_LIVENESS_EVENTS`
 * (src/shared/maestro-lib/control/agent-liveness.ts).
 *
 * A renderer surface that supervises a spawned agent (the wizard's document
 * generators) needs the same answer main does to "is it still working?", and the
 * trap is the same one: for a `--print` stream-json run `data` arrives ONLY with
 * the terminal result, so a silence budget fed by `onData` alone is a hard
 * deadline. A long thinking turn produces `thinking-chunk`, `tool-execution`
 * and `usage` events the whole time and never re-arms it.
 */

import type { AgentLivenessEvent } from '../../shared/maestro-lib/control/agent-liveness';

type LivenessBridgeListener = 'onData' | 'onThinkingChunk' | 'onToolExecution' | 'onUsage';

/**
 * The bridge listener that carries each shared liveness event. Keyed by the
 * shared event type on purpose: an event added to `AGENT_LIVENESS_EVENTS` fails
 * to compile here until its listener is named, so the renderer cannot quietly
 * fall behind the list main supervises with.
 */
const LIVENESS_BRIDGE_LISTENERS: Record<AgentLivenessEvent, LivenessBridgeListener> = {
	data: 'onData',
	'thinking-chunk': 'onThinkingChunk',
	'tool-execution': 'onToolExecution',
	usage: 'onUsage',
};

export interface AgentLivenessSubscriptionOptions {
	/**
	 * Events the caller already hears through a listener of its own. A generator
	 * that buffers output owns an `onData` listener and feeds its watchdog from
	 * there, so it skips `data` here rather than registering a second one.
	 */
	skip?: readonly AgentLivenessEvent[];
}

/**
 * Call `onAlive` on every proof of life from `sessionId`. Returns one cleanup
 * that removes every listener it registered.
 *
 * Listeners are optional-chained because not every bridge exposes all four (the
 * web-desktop bridge, partial test mocks), and a missing one must cost a
 * liveness signal, not the run.
 */
export function subscribeToAgentLiveness(
	sessionId: string,
	onAlive: () => void,
	options: AgentLivenessSubscriptionOptions = {}
): () => void {
	const bridge = window.maestro.process;
	const notify = (sid: string): void => {
		if (sid === sessionId) onAlive();
	};
	const cleanups = (Object.keys(LIVENESS_BRIDGE_LISTENERS) as AgentLivenessEvent[])
		.filter((event) => !options.skip?.includes(event))
		.map((event) => bridge[LIVENESS_BRIDGE_LISTENERS[event]]?.(notify));
	return () => {
		for (const cleanup of cleanups) cleanup?.();
	};
}
