import Atk from 'gi://Atk';
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

const POLL_SECONDS = 3;

const STATES = {
    on: {icon: 'network-vpn-symbolic', opacity: 255, label: 'VPN on'},
    off: {icon: 'network-vpn-disabled-symbolic', opacity: 110, label: 'VPN off'},
    // Exit node selected but unreachable: traffic is going nowhere.
    broken: {icon: 'network-vpn-no-route-symbolic', opacity: 255, label: 'VPN on, exit node offline'},
    stopped: {icon: 'network-vpn-disabled-symbolic', opacity: 110, label: 'VPN off, Tailscale not connected'},
    switching: {icon: 'network-vpn-acquiring-symbolic', opacity: 255, label: 'VPN switching'},
};

const ACTIVATE_KEYS = [
    Clutter.KEY_Return, Clutter.KEY_KP_Enter, Clutter.KEY_ISO_Enter, Clutter.KEY_space,
];

function run(argv, cancellable) {
    return new Promise((resolve, reject) => {
        const proc = Gio.Subprocess.new(argv,
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
        proc.communicate_utf8_async(null, cancellable, (p, res) => {
            try {
                const [, stdout, stderr] = p.communicate_utf8_finish(res);
                resolve({ok: p.get_successful(), stdout, stderr});
            } catch (e) {
                reject(e);
            }
        });
    });
}

function parseState(json) {
    const status = JSON.parse(json);
    if (status.BackendState !== 'Running')
        return 'stopped';
    if (!status.ExitNodeStatus)
        return 'off';
    return status.ExitNodeStatus.Online ? 'on' : 'broken';
}

export default class VpnStatusExtension extends Extension {
    enable() {
        this._poll = null;
        this._toggling = null;

        this._icon = new St.Icon({style_class: 'system-status-icon'});
        this._button = new PanelMenu.Button(0.5, 'VPN Status', true);
        this._button.accessible_role = Atk.Role.PUSH_BUTTON;
        this._button.add_child(this._icon);

        const click = new Clutter.ClickGesture();
        click.connect('recognize', () => this._toggle());
        this._button.add_action(click);
        this._button.connect('key-press-event', (_actor, event) => {
            if (!ACTIVATE_KEYS.includes(event.get_key_symbol()))
                return Clutter.EVENT_PROPAGATE;
            this._toggle();
            return Clutter.EVENT_STOP;
        });

        this._setState('off');
        Main.panel.addToStatusArea(this.uuid, this._button);

        this._refresh();
        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, POLL_SECONDS, () => {
            this._refresh();
            return GLib.SOURCE_CONTINUE;
        });
    }

    disable() {
        GLib.source_remove(this._timer);
        this._timer = null;
        this._poll?.cancel();
        this._poll = null;
        this._toggling?.cancel();
        this._toggling = null;
        this._button.destroy();
        this._button = null;
        this._icon = null;
    }

    _setState(name) {
        const {icon, opacity, label} = STATES[name];
        this._state = name;
        this._icon.icon_name = icon;
        this._icon.opacity = opacity;
        this._button.accessible_name = label;
    }

    async _refresh() {
        if (this._poll || this._toggling)
            return;
        const poll = this._poll = new Gio.Cancellable();

        let state = 'stopped';
        try {
            const {stdout} = await run(['tailscale', 'status', '--json'], poll);
            state = parseState(stdout);
        } catch {
            // tailscaled not running, or no usable output: not protected.
        }

        // Cancelled by a toggle or by disable(): the result is stale.
        if (poll.is_cancelled())
            return;
        this._poll = null;
        this._setState(state);
    }

    async _toggle() {
        if (this._toggling)
            return;
        if (this._state === 'stopped') {
            Main.notifyError('VPN', 'Tailscale is not connected.');
            return;
        }

        const action = this._state === 'off' ? 'on' : 'off';
        const toggling = this._toggling = new Gio.Cancellable();
        this._poll?.cancel();
        this._poll = null;
        this._setState('switching');

        let error = null;
        try {
            const {ok, stderr} = await run(['fish', '-c', `vpn ${action}`], toggling);
            if (!ok)
                error = stderr.trim() || 'Unknown error';
        } catch (e) {
            error = e.message;
        }

        if (toggling.is_cancelled())
            return;
        this._toggling = null;
        if (error)
            Main.notifyError(`Could not turn VPN ${action}`, error);
        this._refresh();
    }
}
