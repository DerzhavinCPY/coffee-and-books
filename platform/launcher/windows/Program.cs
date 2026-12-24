using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;

[assembly: AssemblyTitle("Coffee and Books")]
[assembly: AssemblyDescription("Запуск сайта Кофе и Книги")]
[assembly: AssemblyProduct("Coffee and Books")]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyFileVersion("0.1.0.0")]
[assembly: ComVisible(false)]

internal static class Program
{
    [STAThread]
    private static int Main()
    {
        bool quiet = Environment.GetEnvironmentVariable("OPEN_BROWSER") == "0";
        string directory = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
        string script = Path.Combine(directory, "Запуск Windows 10 и 11.cmd");
        if (!File.Exists(script))
            return Fail("Рядом с Coffee and Books Windows 10 и 11.exe не найден файл «Запуск Windows 10 и 11.cmd». Распакуйте комплект полностью.", quiet, 2);

        try
        {
            ProcessStartInfo start = new ProcessStartInfo();
            start.FileName = Path.Combine(Environment.SystemDirectory, "cmd.exe");
            start.Arguments = "/d /s /c \"\"%COFFEE_AND_BOOKS_CMD%\"\"";
            start.WorkingDirectory = directory;
            start.UseShellExecute = false;
            start.CreateNoWindow = quiet;
            start.WindowStyle = quiet ? ProcessWindowStyle.Hidden : ProcessWindowStyle.Normal;
            start.EnvironmentVariables["COFFEE_AND_BOOKS_CMD"] = script;
            using (Process child = Process.Start(start))
            {
                if (child == null) return Fail("Не удалось запустить сайт.", quiet, 1);
                child.WaitForExit();
                return child.ExitCode;
            }
        }
        catch (Exception error)
        {
            return Fail("Не удалось запустить сайт: " + error.Message, quiet, 1);
        }
    }

    private static int Fail(string message, bool quiet, int code)
    {
        if (quiet) Console.Error.WriteLine(message);
        else MessageBox.Show(message, "Кофе и Книги", MessageBoxButtons.OK, MessageBoxIcon.Error);
        return code;
    }
}
