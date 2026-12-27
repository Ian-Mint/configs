function vpn --description 'Route all traffic through the home Tailscale exit node'
    switch "$argv[1]"
        case on
            tailscale set --exit-node=ian-inspiron-5379 --exit-node-allow-lan-access=false
        case off
            tailscale set --exit-node=
        case '*'
            echo "usage: vpn on|off" >&2
            return 1
    end
end
