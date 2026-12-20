import { createTheme } from '@mui/material/styles';
export const LIGHT = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
export const DARK = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#0ca30c', '#9085e9', '#e66767'];
export const STATUS = { good: '#0ca30c', warning: '#fab219', serious: '#ec835a', critical: '#d03b3b' };
export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'class' },
  colorSchemes: {
    light: { palette: { primary: { main: '#2a78d6' }, success: { main: '#087f08' }, warning: { main: '#b86e00' }, error: { main: '#d03b3b' }, background: { default: '#f5f6f8', paper: '#ffffff' }, divider: 'rgba(15,23,42,.1)' } },
    dark: { palette: { primary: { main: '#5598e7' }, success: { main: '#3fbf3f' }, warning: { main: '#fab219' }, error: { main: '#f07070' }, background: { default: '#0f1216', paper: '#171b21' }, divider: 'rgba(255,255,255,.09)' } },
  },
  shape: { borderRadius: 10 },
  typography: { fontFamily: '"Inter Variable", Inter, system-ui, sans-serif', fontSize: 13.5, h4: { fontWeight: 650, fontSize: '1.65rem', letterSpacing: '-.02em' }, h5: { fontWeight: 650, fontSize: '1.3rem', letterSpacing: '-.015em' }, h6: { fontWeight: 600, fontSize: '1rem' }, subtitle2: { fontWeight: 600 }, button: { textTransform: 'none', fontWeight: 550 } },
  components: {
    MuiCard: { defaultProps: { variant: 'outlined' } }, MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiButton: { defaultProps: { disableElevation: true, size: 'small' } }, MuiChip: { defaultProps: { size: 'small' }, styleOverrides: { label: { fontWeight: 550 } } },
    MuiToggleButton: { styleOverrides: { root: { textTransform: 'none', paddingBlock: 3, paddingInline: 12 } } },
    MuiListItemButton: { styleOverrides: { root: { borderRadius: 8 } } }, MuiTooltip: { defaultProps: { arrow: true } },
  },
});
