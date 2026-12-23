return {
  "obsidian-nvim/obsidian.nvim",
  version = "*", -- latest release
  -- only load for markdown files inside the vault
  event = {
    "BufReadPre " .. vim.fn.expand("~") .. "/Documents/Obsidian Vault/*.md",
    "BufNewFile " .. vim.fn.expand("~") .. "/Documents/Obsidian Vault/*.md",
  },
  cmd = "Obsidian",
  ---@module 'obsidian'
  ---@type obsidian.config
  opts = {
    legacy_commands = false,
    workspaces = {
      {
        name = "personal",
        path = "~/Documents/Obsidian Vault",
      },
    },
    picker = {
      name = "snacks.picker",
    },
  },
}
