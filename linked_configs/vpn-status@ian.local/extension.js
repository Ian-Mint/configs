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
};

function parseState(json) {
    const status = JSON.parse(json);
    if (status.BackendState !== 'Running' || !status.ExitNodeStatus)
        return 'off';
    return status.ExitNodeStatus.Online ? 'on' : 'broken';
}

export default class VpnStatusExtension extends Extension {
    enable() {
        this._cancellable = new Gio.Cancellable();
        this._busy = false;

        this._icon = new St.Icon({style_class: 'system-status-icon'});
        this._button = new PanelMenu.Button(0.5, 'VPN Status', true);
        this._button.y_align = Clutter.ActorAlign.FILL;
        this._button.add_child(this._icon);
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
        this._cancellable.cancel();
        this._cancellable = null;
        this._button.destroy();
        this._button = null;
        this._icon = null;
    }

    _setState(name) {
        const {icon, opacity, label} = STATES[name];
        this._icon.icon_name = icon;
        this._icon.opacity = opacity;
        this._button.accessible_name = label;
    }

    _refresh() {
        if (this._busy)
            return;
        this._busy = true;

        const cancellable = this._cancellable;
        const finish = state => {
            // Ignore results that arrive after disable().
            if (cancellable.is_cancelled())
                return;
            this._busy = false;
            this._setState(state);
        };

        try {
            const proc = Gio.Subprocess.new(
                ['tailscale', 'status', '--json'],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
            proc.communicate_utf8_async(null, cancellable, (p, res) => {
                let state = 'off';
                try {
                    const [, stdout] = p.communicate_utf8_finish(res);
                    state = parseState(stdout);
                } catch {
                    // tailscaled not running, or no usable output: not protected.
                }
                finish(state);
            });
        } catch {
            finish('off');
        }
    }
}
