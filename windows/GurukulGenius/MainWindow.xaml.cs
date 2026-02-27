using Microsoft.Web.WebView2.Wpf;
using System.Windows;

namespace GurukulGenius
{
    public partial class MainWindow : Window
    {
        public MainWindow()
        {
            InitializeComponent();
            var web = new WebView2();
            Content = web;
            Loaded += async (_, __) =>
            {
                await web.EnsureCoreWebView2Async();
                web.Source = new System.Uri("http://localhost:8080");
            };
        }
    }
}
