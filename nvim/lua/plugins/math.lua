-- Render LaTeX math in markdown as inline images (needs a terminal with kitty
-- graphics support, e.g. ghostty). snacks compiles each equation with tectonic.
return {
  {
    "folke/snacks.nvim",
    opts = {
      image = { enabled = true },
    },
  },
  {
    "nvim-treesitter/nvim-treesitter",
    opts = { ensure_installed = { "latex" } },
  },
  {
    "mason-org/mason.nvim",
    opts = { ensure_installed = { "tectonic" } },
  },
  {
    "MeanderingProgrammer/render-markdown.nvim",
    optional = true,
    opts = {
      -- leave equations to snacks
      latex = { enabled = false },
    },
  },
}
