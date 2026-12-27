-- Go tools that mason builds from source, so they need the `go` toolchain.
local go_tools = { "goimports", "gofumpt", "delve" }
local has_go = vim.fn.executable("go") == 1

return {
  {
    "mason-org/mason.nvim",
    opts = function(_, opts)
      -- LazyVim installs every entry in this list, and errors with "Package is
      -- already installing" on duplicates (the rust and clangd extras both add codelldb).
      local seen = {}
      opts.ensure_installed = vim.tbl_filter(function(tool)
        if seen[tool] or (not has_go and vim.tbl_contains(go_tools, tool)) then
          return false
        end
        seen[tool] = true
        return true
      end, opts.ensure_installed or {})
    end,
  },
  {
    "neovim/nvim-lspconfig",
    opts = {
      servers = {
        gopls = { enabled = has_go },
      },
    },
  },
}
