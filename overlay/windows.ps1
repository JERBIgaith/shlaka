# Windows player. Uses the PowerShell and WPF that ship with Windows, so there's nothing to install.
param([Parameter(Mandatory = $true)][string]$Spec)
$ErrorActionPreference = 'Stop'

$data = [System.IO.File]::ReadAllText($Spec, [System.Text.Encoding]::UTF8) | ConvertFrom-Json

$player = $null
if ($data.sound) {
    $player = New-Object System.Media.SoundPlayer $data.sound
    $player.Load()
}
if (-not $data.show) {
    if ($player) { $player.PlaySync() }
    exit 0
}

Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class ShlakaWindow {
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hWnd, int index);
    [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr hWnd, int index, int value);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hWnd, int command);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int w, int h, uint flags);
    public static void Float(IntPtr hWnd) {
        // Transparent to clicks (0x20), hidden from Alt+Tab (0x80), never takes focus (0x8000000).
        SetWindowLong(hWnd, -20, GetWindowLong(hWnd, -20) | 0x20 | 0x80 | 0x80000 | 0x8000000);
        // This process is started hidden, and Windows applies that to its first window too.
        ShowWindow(hWnd, 8);
        SetWindowPos(hWnd, new IntPtr(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);
    }
}
'@

$W = [System.Windows.SystemParameters]::PrimaryScreenWidth
$H = [System.Windows.SystemParameters]::PrimaryScreenHeight

$window = New-Object System.Windows.Window
$window.WindowStyle = 'None'
$window.ResizeMode = 'NoResize'
$window.AllowsTransparency = $true
$window.Background = [System.Windows.Media.Brushes]::Transparent
$window.ShowInTaskbar = $false
$window.ShowActivated = $false
$window.Topmost = $true
$window.IsHitTestVisible = $false
$window.Left = 0
$window.Top = 0
$window.Width = $W
$window.Height = $H

$canvas = New-Object System.Windows.Controls.Canvas
$window.Content = $canvas

$script:sprites = @()
foreach ($part in @($data.burst, $data.object)) {
    $bitmap = New-Object System.Windows.Media.Imaging.BitmapImage
    $bitmap.BeginInit()
    $bitmap.CacheOption = 'OnLoad'
    $bitmap.UriSource = New-Object System.Uri $part.png
    $bitmap.EndInit()
    $bitmap.Freeze()

    $side = [double]$part.size * $H
    $image = New-Object System.Windows.Controls.Image
    $image.Source = $bitmap
    $image.Width = $side
    $image.Height = $side
    $image.Opacity = 0
    $image.RenderTransformOrigin = New-Object System.Windows.Point 0.5, 0.5
    $scale = New-Object System.Windows.Media.ScaleTransform
    $turn = New-Object System.Windows.Media.RotateTransform
    $group = New-Object System.Windows.Media.TransformGroup
    $group.Children.Add($scale)
    $group.Children.Add($turn)
    $image.RenderTransform = $group
    [void]$canvas.Children.Add($image)
    $script:sprites += [pscustomobject]@{ Image = $image; Scale = $scale; Turn = $turn; Side = $side; Frames = $part.frames }
}

$script:last = $data.object.frames.Count - 1
$script:watch = New-Object System.Diagnostics.Stopwatch

$window.Add_SourceInitialized({
    $handle = (New-Object System.Windows.Interop.WindowInteropHelper $window).Handle
    [ShlakaWindow]::Float($handle)
})
$window.Add_ContentRendered({
    $handle = (New-Object System.Windows.Interop.WindowInteropHelper $window).Handle
    [ShlakaWindow]::Float($handle)
    if ($player) { $player.Play() }
    $script:watch.Start()
    $script:timer.Start()
})

$script:timer = New-Object System.Windows.Threading.DispatcherTimer ([System.Windows.Threading.DispatcherPriority]::Render)
$script:timer.Interval = [TimeSpan]::FromMilliseconds(15)
$script:timer.Add_Tick({
    $now = $script:watch.Elapsed.TotalSeconds
    if ($now -gt $data.seconds) {
        $script:timer.Stop()
        $window.Close()
        return
    }
    $n = [Math]::Min($script:last, [int][Math]::Floor($now * $data.fps))
    foreach ($s in $script:sprites) {
        $f = $s.Frames[$n]
        [System.Windows.Controls.Canvas]::SetLeft($s.Image, [double]$f[0] * $W - $s.Side / 2)
        [System.Windows.Controls.Canvas]::SetTop($s.Image, [double]$f[1] * $H - $s.Side / 2)
        $s.Turn.Angle = [double]$f[2]
        $s.Scale.ScaleX = [double]$f[3]
        $s.Scale.ScaleY = [double]$f[3]
        $s.Image.Opacity = [double]$f[4]
    }
})

[void]$window.ShowDialog()
exit 0
