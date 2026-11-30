/**
 * Tests for subscribeToAgentLiveness - the renderer twin of AGENT_LIVENESS_EVENTS.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { subscribeToAgentLiveness } from '../../../renderer/services/agentLiveness';
import { AGENT_LIVENESS_EVENTS } from '../../../shared/maestro-lib/control/agent-liveness';

type Alive = (sessionId: string) => void;

describe('subscribeToAgentLiveness', () => {
	const bridge = window.maestro.process as unknown as Record<string, unknown>;
	const names = ['onData', 'onThinkingChunk', 'onToolExecution', 'onUsage'] as const;
	const saved = new Map<string, unknown>();
	let stop: Record<string, ReturnType<typeof vi.fn>>;
	let listen: Record<string, ReturnType<typeof vi.fn<(alive: Alive) => () => void>>>;

	beforeEach(() => {
		stop = {};
		listen = {};
		for (const name of names) {
			saved.set(name, bridge[name]);
			stop[name] = vi.fn();
			listen[name] = vi.fn((_alive: Alive) => stop[name]);
			bridge[name] = listen[name];
		}
	});

	afterEach(() => {
		for (const name of names) {
			if (saved.get(name) === undefined) delete bridge[name];
			else bridge[name] = saved.get(name);
		}
	});

	it('listens to one bridge event per shared liveness event', () => {
		subscribeToAgentLiveness('run-1', vi.fn());
		expect(names).toHaveLength(AGENT_LIVENESS_EVENTS.length);
		for (const name of names) expect(listen[name]).toHaveBeenCalledOnce();
	});

	it('reports only the supervised session, and stops on cleanup', () => {
		const onAlive = vi.fn();
		const cleanup = subscribeToAgentLiveness('run-1', onAlive);
		for (const name of names) listen[name].mock.calls[0][0]('someone-else');
		expect(onAlive).not.toHaveBeenCalled();
		for (const name of names) listen[name].mock.calls[0][0]('run-1');
		expect(onAlive).toHaveBeenCalledTimes(names.length);
		cleanup();
		for (const name of names) expect(stop[name]).toHaveBeenCalledOnce();
	});

	it('leaves a skipped event to the listener the caller already owns', () => {
		subscribeToAgentLiveness('run-1', vi.fn(), { skip: ['data'] });
		expect(listen.onData).not.toHaveBeenCalled();
		expect(listen.onThinkingChunk).toHaveBeenCalledOnce();
		expect(listen.onToolExecution).toHaveBeenCalledOnce();
		expect(listen.onUsage).toHaveBeenCalledOnce();
	});

	it('tolerates a bridge that does not expose every listener', () => {
		delete bridge.onUsage;
		delete bridge.onToolExecution;
		const onAlive = vi.fn();
		const cleanup = subscribeToAgentLiveness('run-1', onAlive);
		listen.onThinkingChunk.mock.calls[0][0]('run-1');
		expect(onAlive).toHaveBeenCalledOnce();
		expect(cleanup).not.toThrow();
	});
});
