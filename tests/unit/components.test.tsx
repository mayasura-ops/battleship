// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPlayer, placeShip } from '../../src/game/index';
import { PlacementScreen } from '../../src/components/screens/PlacementScreen';
import { PrivacyGate } from '../../src/components/screens/PrivacyGate';
import { HomeScreen } from '../../src/components/screens/HomeScreen';
import { ShotHistory } from '../../src/components/ShotHistory';
import { CreditsDialog } from '../../src/components/CreditsDialog';
import { StopExit } from '../../src/components/StopExit';
import { FleetPanel } from '../../src/components/FleetPanel';
import { DEFAULT_SETTINGS } from '../../src/state/gameState';

afterEach(() => cleanup());

describe('PrivacyGate', () => {
  it('names the incoming player, renders no board, and calls back on continue', () => {
    const onContinue = vi.fn();
    render(<PrivacyGate nextPlayerName="Ada" purpose="battle" onContinue={onContinue} />);
    expect(screen.getByText(/Pass the device to Ada/)).toBeTruthy();
    expect(screen.queryByRole('grid')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(onContinue).toHaveBeenCalledOnce();
  });
});

describe('PlacementScreen', () => {
  it('keeps the finish button disabled until all five ships are placed', () => {
    render(
      <PlacementScreen
        player={createPlayer('Ada')}
        era="classic"
        finishLabel="Start battle"
        onPlace={vi.fn()}
        onRandomize={vi.fn()}
        onUndo={vi.fn()}
        onClear={vi.fn()}
        onFinish={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Start battle' })).toHaveProperty('disabled', true);
    expect(screen.getByText(/place your fleet \(0\/5 placed\)/)).toBeTruthy();
  });

  it('wires the Randomize and Rotate controls', () => {
    const onRandomize = vi.fn();
    render(
      <PlacementScreen
        player={createPlayer('Ada')}
        era="classic"
        finishLabel="Start battle"
        onPlace={vi.fn()}
        onRandomize={onRandomize}
        onUndo={vi.fn()}
        onClear={vi.fn()}
        onFinish={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Randomize remaining/ }));
    expect(onRandomize).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /Rotate \(horizontal\)/ }));
    expect(screen.getByRole('button', { name: /Rotate \(vertical\)/ })).toBeTruthy();
  });
});

describe('ShotHistory', () => {
  it('lists shots in order with outcomes, newest last', () => {
    render(
      <ShotHistory
        title="Ada's shots"
        entries={[
          { coordLabel: 'B7', outcome: 'miss' },
          { coordLabel: 'C7', outcome: 'hit' },
          { coordLabel: 'D7', outcome: 'sunk' },
        ]}
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[2]?.textContent).toContain('D7');
    expect(items[2]?.textContent).toContain('sunk');
  });
});

describe('HomeScreen', () => {
  it('shows a second name field in local mode and submits settings', () => {
    const onStart = vi.fn();
    render(<HomeScreen initial={DEFAULT_SETTINGS} onStart={onStart} />);

    fireEvent.click(screen.getByRole('button', { name: /2 players/ }));
    expect(screen.getByLabelText(/Player 2 name/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Your name|Player 1 name/), {
      target: { value: 'Ada' },
    });
    fireEvent.change(screen.getByLabelText(/Player 2 name/), {
      target: { value: 'Bo' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Start — place your fleet/ }));

    expect(onStart).toHaveBeenCalledWith({
      mode: 'local',
      difficulty: 'easy',
      player1Name: 'Ada',
      player2Name: 'Bo',
      theme: 'classic',
      salvo: false,
      fleetSize: 'classic',
      extraShot: false,
      soundEnabled: false,
    });
  });

  it('mounts with Classic selected even when initial settings use another era', () => {
    render(
      <HomeScreen
        initial={{ ...DEFAULT_SETTINGS, theme: 'ancient' }}
        onStart={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /Classic/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: /Ancient/ }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('selects a theme card and submits it with the settings', () => {
    const onStart = vi.fn();
    render(<HomeScreen initial={DEFAULT_SETTINGS} onStart={onStart} />);

    fireEvent.click(screen.getByRole('button', { name: /Ancient/ }));
    expect(screen.getByRole('button', { name: /Ancient/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: /Start — place your fleet/ }));

    expect(onStart).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, theme: 'ancient' });
  });
});

describe('ship overlays in placement', () => {
  it('renders a ghost silhouette on hover in a non-Classic era', () => {
    const { container } = render(
      <PlacementScreen
        player={createPlayer('Ada')}
        era="ancient"
        finishLabel="Start battle"
        onPlace={vi.fn()}
        onRandomize={vi.fn()}
        onUndo={vi.fn()}
        onClear={vi.fn()}
        onFinish={vi.fn()}
      />,
    );
    expect(screen.getByText('Quinquereme')).toBeTruthy();
    fireEvent.mouseEnter(screen.getByRole('button', { name: /^A1:/ }));
    expect(container.querySelector('.ship-overlay-ghost-valid img')).not.toBeNull();
  });

  it('renders a ghost raster overlay in Classic (art sourced for Classic slots)', () => {
    const { container } = render(
      <PlacementScreen
        player={createPlayer('Ada')}
        era="classic"
        finishLabel="Start battle"
        onPlace={vi.fn()}
        onRandomize={vi.fn()}
        onUndo={vi.fn()}
        onClear={vi.fn()}
        onFinish={vi.fn()}
      />,
    );
    fireEvent.mouseEnter(screen.getByRole('button', { name: /^A1:/ }));
    expect(container.querySelector('.ship-overlay-ghost-valid img')).not.toBeNull();
  });

  it('renders solid overlays for already placed ships', () => {
    const player = placeShip(createPlayer('Ada'), 'destroyer', { col: 0, row: 0 }, 'horizontal');
    const { container } = render(
      <PlacementScreen
        player={player}
        era="wwii"
        finishLabel="Start battle"
        onPlace={vi.fn()}
        onRandomize={vi.fn()}
        onUndo={vi.fn()}
        onClear={vi.fn()}
        onFinish={vi.fn()}
      />,
    );
    expect(container.querySelectorAll('.ship-overlay-placed img')).toHaveLength(1);
  });
});

describe('Salvo Home switch', () => {
  it('reflects initial.salvo and submits salvo', () => {
    const onStart = vi.fn();
    render(<HomeScreen initial={{ ...DEFAULT_SETTINGS, salvo: true }} onStart={onStart} />);
    const sw = screen.getByRole('switch', { name: /Salvo mode/ });
    expect(sw.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Start — place your fleet/ }));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ salvo: true }));
  });

  it('toggles from off to on', () => {
    const onStart = vi.fn();
    render(<HomeScreen initial={DEFAULT_SETTINGS} onStart={onStart} />);
    const sw = screen.getByRole('switch', { name: /Salvo mode/ });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    expect(sw.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Start — place your fleet/ }));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ salvo: true }));
  });
});

describe('variant + sound Home switches', () => {
  it('sound toggle persists immediately via onUpdateSettings and reflects state', () => {
    const onUpdateSettings = vi.fn();
    render(
      <HomeScreen
        initial={DEFAULT_SETTINGS}
        onStart={vi.fn()}
        onUpdateSettings={onUpdateSettings}
      />,
    );
    const sw = screen.getByRole('switch', { name: /Sound effects/ });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    expect(onUpdateSettings).toHaveBeenCalledWith({ soundEnabled: true });
    expect(sw.getAttribute('aria-checked')).toBe('true');
  });

  it('extra-shot toggle is disabled while Salvo is on', () => {
    render(<HomeScreen initial={{ ...DEFAULT_SETTINGS, salvo: true }} onStart={vi.fn()} />);
    const sw = screen.getByRole('switch', { name: /Extra shot on hit/ });
    expect((sw as HTMLButtonElement).disabled).toBe(true);
  });

  it('quick fleet switch submits fleetSize quick', () => {
    const onStart = vi.fn();
    render(<HomeScreen initial={DEFAULT_SETTINGS} onStart={onStart} />);
    fireEvent.click(screen.getByRole('switch', { name: /Quick fleet/ }));
    fireEvent.click(screen.getByRole('button', { name: /Start — place your fleet/ }));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ fleetSize: 'quick' }));
  });

  it('online create/join controls call back with host rules', async () => {
    const onCreateRoom = vi.fn(async () => undefined);
    const onJoinRoom = vi.fn(async () => undefined);
    render(
      <HomeScreen
        initial={DEFAULT_SETTINGS}
        onStart={vi.fn()}
        onCreateRoom={onCreateRoom}
        onJoinRoom={onJoinRoom}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Online \(local server\)/ }));
    fireEvent.change(screen.getByLabelText(/Display name/), { target: { value: 'Ada' } });
    fireEvent.click(screen.getByRole('button', { name: /Create room/ }));
    expect(onCreateRoom).toHaveBeenCalledWith('Ada', expect.objectContaining({ fleetSize: 'classic' }));
    fireEvent.change(screen.getByLabelText(/Room code/), { target: { value: 'ABC123' } });
    fireEvent.click(screen.getByRole('button', { name: /Join room/ }));
    expect(onJoinRoom).toHaveBeenCalledWith('ABC123', 'Ada');
  });
});

describe('CreditsDialog', () => {
  it('renders entries with licence links and closes', () => {
    const onClose = vi.fn();
    render(<CreditsDialog onClose={onClose} />);
    expect(screen.getByRole('heading', { name: /Image credits/ })).toBeTruthy();
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    expect(links.some((a) => (a.getAttribute('href') ?? '').includes('creativecommons'))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Close/ }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('StopExit', () => {
  it('cancel keeps the game, confirm exits', () => {
    const onExit = vi.fn();
    render(<StopExit onExit={onExit} />);
    fireEvent.click(screen.getByRole('button', { name: /^Stop & exit$/ }));
    expect(screen.getByText(/current game will be discarded/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Cancel/ }));
    expect(onExit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^Stop & exit$/ }));
    fireEvent.click(screen.getByRole('button', { name: /Discard game and exit/ }));
    expect(onExit).toHaveBeenCalledOnce();
  });
});

describe('FleetPanel thumbnails', () => {
  it('renders artwork thumbnails beside ship names', () => {
    const { container } = render(
      <FleetPanel
        title="Ada's fleet"
        entries={[{ id: 'carrier', name: 'Carrier', length: 5, sunk: false, detail: '0 hits', era: 'wwii' }]}
      />,
    );
    expect(screen.getByText('Carrier')).toBeTruthy();
    expect(container.querySelector('.fleet-thumb img')).not.toBeNull();
  });
});

describe('Home server shutdown button', () => {
  it('hidden when config fetch fails/404s', async () => {
    const orig = globalThis.fetch;
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('no server')) as never;
    try {
      render(<HomeScreen initial={DEFAULT_SETTINGS} onStart={vi.fn()} />);
      await screen.findByRole('button', { name: /Start — place your fleet/ });
      expect(screen.queryByRole('button', { name: /Stop & exit server/ })).toBeNull();
    } finally {
      globalThis.fetch = orig;
    }
  });

  it('shown when config returns shutdownAvailable true', async () => {
    const orig = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ shutdownAvailable: true }),
    }) as never;
    try {
      render(<HomeScreen initial={DEFAULT_SETTINGS} onStart={vi.fn()} />);
      expect(await screen.findByRole('button', { name: /Stop & exit server/ })).toBeTruthy();
    } finally {
      globalThis.fetch = orig;
    }
  });
});
