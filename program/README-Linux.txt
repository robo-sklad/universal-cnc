Универсал — система ЧПУ, версия 2.0 (Linux x86-64)

Запуск:
  chmod +x universal_cnc
  ./universal_cnc

Доступ к USB-контроллеру GRBL:
  sudo usermod -aG dialout $USER

После добавления в группу dialout выйдите из сеанса и войдите снова,
затем подключите контроллер по USB. Порт обычно называется
/dev/ttyUSB0 или /dev/ttyACM0.
