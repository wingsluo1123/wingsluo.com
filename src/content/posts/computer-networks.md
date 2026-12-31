---
title: "计网"
pubDatetime: 2026-11-09T00:00:00+08:00
description: "计网etudier"
tags: ["etudier"]
draft: false
typora-root-url: ../../../public
typora-copy-images-to: ../../../public/images/computer-networks
---

## 第一章 概述

### **端系统之间的两种通信方式**

**客户 - 服务器方式** ：描述的是进程之间的服务与被服务的关系d

**对等连接方式 ( peer to peer )**

<img src="/images/computer-networks/image-20261123105351540.png" alt="image-20261123105351540" style="zoom:67%;" />



### **习题**

TCP / IP 参考模型

![image-20261123125034832](/images/computer-networks/image-20261123125034832.png)

OSI 网络分层

![image-20261123124555909](/images/computer-networks/image-20261123124555909.png)

![image-20261123125742760](/images/computer-networks/image-20261123125742760.png)

数据链路层解决的是点到点，传输层（运输层）解决的是端到端（也就是进程之间），网络层解决的是主机与主机之间的逻辑通信

![image-20261123124519024](/images/computer-networks/image-20261123124519024.png)

先记着结论吧。。。

![image-20261123125310582](/images/computer-networks/image-20261123125310582.png)

这个也先记着。。。ICMP 是网际层的一个协议

![image-20261123125430550](/images/computer-networks/image-20261123125430550.png)

![image-20261123125956943](/images/computer-networks/image-20261123125956943.png)

时延

<img src="/images/computer-networks/image-20261123133238484.png" alt="image-20261123133238484" style="zoom: 33%;" />

<img src="/images/computer-networks/image-20261123135119441.png" alt="image-20261123135119441" style="zoom: 40%;" />

![image-20261123140807500](/images/computer-networks/image-20261123140807500.png)

![image-20261123141201614](/images/computer-networks/image-20261123141201614.png)

![image-20261123141631898](/images/computer-networks/image-20261123141631898.png)



## 第二章 物理层

### 习题

![image-20261123141805040](/images/computer-networks/image-20261123141805040.png)

![image-20261123142010566](/images/computer-networks/image-20261123142010566.png)

![image-20261123143008032](/images/computer-networks/image-20261123143008032.png)

![image-20261123143205539](/images/computer-networks/image-20261123143205539.png)

![image-20261123143856350](/images/computer-networks/image-20261123143856350.png)

![image-20261123144009085](/images/computer-networks/image-20261123144009085.png)

![image-20261123144209244](/images/computer-networks/image-20261123144209244.png)



## 第三章 数据传输层

### 封装成帧

### 差错检测

比特在传输过程中，0变成1，1变成0

误码率BER：错误的比特占总比特的比值

**奇偶校验**

![计算机网络笔记配图 1](/images/computer-networks/image-20261107124805256.png)

但是当误码的个数为偶数的时候，无法检测出误码，**漏检率**较高

**循环冗余校验 CRC**

漏检率很低，易于硬件实现

双方约定一个生成多项式，发送方计算出差错检测码放在后面，接收方计算结果和差错检测码对比

生成多项式必须包含最低次项

发送方：

![计算机网络笔记配图 2](/images/computer-networks/image-20261107131451301.png)

接收方：

![计算机网络笔记配图 3](/images/computer-networks/image-20261107132152370.png)

**检错码只能检测传输错误，无法定位错误并纠错**

纠错码开销大，较少使用

### 可靠传输

![计算机网络笔记配图 4](/images/computer-networks/image-20261107132849714.png)

**传输差错**包括：比特差错，分组丢失，分组失序，分组重复（后三者一般会出现在数据链路层的上层）

分组丢失：路由器输入队列快满了，主动丢弃收到的分组

分组失序：发送的顺序和接收的顺序不一样，最快发送的不一定最快接收

分组重复：发送方发送的分组由于某种原因滞留在网络中，触发了超时重发，第二次发送的分组到达接收方后，一段时间后第一次发送的分组又到达了接收方，重复接收了

一般情况下，有线链路的误码率很低，为节省开销，不要求数据链路层向上提供可靠传输

无线链路易受干扰，要求数据链路层必须要为上层提供可靠传输服务

可靠传输的实现开销较大，要看实际需求来决定是否使用

可靠传输的实现机制可以用到计算机网络的各层协议中，不止数据链路层

### 可靠传输实现机制——停止等待协议 SW

![计算机网络笔记配图 5](/images/computer-networks/image-20261107140416622.png)

![计算机网络笔记配图 6](/images/computer-networks/image-20261107141128412.png)

![计算机网络笔记配图 7](/images/computer-networks/image-20261107141722007.png)

如果只在数据链路层实现停止等待协议，可以不给确认分组编号

**注意事项**

![计算机网络笔记配图 8](/images/computer-networks/image-20261107142017602.png)

协议的信道利用率：

![计算机网络笔记配图 9](/images/computer-networks/image-20261107142304957.png)

![计算机网络笔记配图 10](/images/computer-networks/image-20261107143239698.png)

当往返时延RTT远大于发送时延Td的时候，**信道利用率非常低**，比如卫星链路。于是有了另外两种协议

### 可靠传输实现机制——回退N帧协议 GBN

![计算机网络笔记配图 11](/images/computer-networks/image-20261107144918710.png)

发送窗口图示（**注意窗口是接收到一个 ACK 就会滑动一次，而不是5个5个的移动**）

![计算机网络笔记配图 12](/images/computer-networks/image-20261107144946548.png)

接收窗口图示

![计算机网络笔记配图 13](/images/computer-networks/image-20261107145005973.png)

**累积确认**：接收方发送带序号的确认分组，例如：只要发送方收到ACK 4后，那么即使ACK 2丢失了，发送方也可能不必重传

**出现差错**：如图，发送这5个分组，但是5出现了差错，接收方检错并丢弃，接下来的4个分组的每一个都无法与当前窗口序号匹配，于是就发送最后一次发送的ACK 4给发送方（发送4次ACK 4），发送方之前已经接收过ACK 4 了，于是就知道当前的5个分组中肯定发生了传输错误，立即重传

**如果Wt大小超过范围，那么当ACK帧丢失并触发超市重传后，接收方无法分辨是否是新的分组还是旧的分组，会直接接收**

![计算机网络笔记配图 14](/images/computer-networks/image-20261107151301240.png)

总结：

![计算机网络笔记配图 15](/images/computer-networks/image-20261107152655349.png)

![计算机网络笔记配图 16](/images/computer-networks/image-20261107151852014.png)

**题目**

![计算机网络笔记配图 17](/images/computer-networks/image-20261107152216201.png)

为什么需要SR

![计算机网络笔记配图 18](/images/computer-networks/image-20261108110736826.png)

### 可靠传输实现机制——选择重传协议 SR

![计算机网络笔记配图 19](/images/computer-networks/image-20261108111954600.png)

接收窗口的数量可以与发送窗口的数量相同

![计算机网络笔记配图 20](/images/computer-networks/image-20261108111105604-1794107466790-1.png)

假设发送方发送了0到3号分组，但是2号丢失了，那么接收0和接收1都会向前滑动一次，但是接收3的时候，不会移动，但是会发送ACK 3给发送方。

![计算机网络笔记配图 21](/images/computer-networks/image-20261108111532955.png)

发送方每接收一个ACK 就向前滑动一个位置（前提是按序的ACK，如果是ACK 3的话就不会移动），发送方现在继续发送4 5给接收方，过一会，2号的超市重传计时器触发，2号重传，接收方依次发送对应的ACK给发送方，这时候双方都能够移动窗口了。

如果窗口数量超过了总编号数量的一半，那么出现接收方无法分辨新旧分组。发送方发送0到4，接收方依次接收并滑动窗口，并发送ACK 0-4，但是ACK 0丢失了，发送方触发超时重传，重新发送0给接收方，但此时接收方的窗口已经滑动了，包含了下一个0号位置，这时接收方接收的0号分组其实是失序的，但是却无法分辨出来，直接接收。

![计算机网络笔记配图 22](/images/computer-networks/image-20261108114820052.png)

**题目**

![计算机网络笔记配图 23](/images/computer-networks/image-20261108115521989.png)

要点：超时的才重传

### 点对点协议 PPP (point to point protocol)

目前使用最广泛的点对点数据链路层协议

**帧格式**

![计算机网络笔记配图 24](/images/computer-networks/image-20261108120944880.png)

**如何实现透明传输**

PPP 帧会有定界符，帧中含有数据部分，但是如果数据部分中包含了与定界符相同的字节，接收方该如何确定数据部分是哪一部分呢？

**字节填充法：插入转义字符**

<img src="/images/computer-networks/image-20261111161006031.png" alt="image-20261111161006031" style="zoom: 80%;" />

**比特填充法：插入“插入比特 0 ”**

<img src="/images/computer-networks/image-20261120143442046.png" alt="image-20261120143442046" style="zoom: 67%;" />

**如何进行差错检测**

循环冗余校验

![image-20261120143640757](/images/computer-networks/image-20261120143640757.png)

![image-20261120144032719](/images/computer-networks/image-20261120144032719.png)

**使用PPP的数据链路层不向上提供可靠传输**

**工作状态：这页 PPT 真没看懂，连图都懒得截图了，还需要沉淀**

### 媒体接入控制 - 基本概念

在一条总线上，如果两台设备同时发送信号，就会发生信号的碰撞

共享信道需要着重考虑如何协调多个发送站点和接收站点对一个共享传输媒体的占用，也就是媒体接入控制 Medium Access Control

![image-20261120144832456](/images/computer-networks/image-20261120144832456.png)

![image-20261120150032700](/images/computer-networks/image-20261120150032700.png)

### 媒体接入控制 - 静态划分信道

**频分复用 FDM**

![image-20261120151908501](/images/computer-networks/image-20261120151908501.png)

**时分复用 TDM**

![image-20261120152032184](/images/computer-networks/image-20261120152032184.png)

**波分复用 WDM**

![image-20261120152334676](/images/computer-networks/image-20261120152334676.png)

**码分复用 CDM**

![image-20261206200147887](/images/computer-networks/image-20261206200147887.png)

![image-20261206200345967](/images/computer-networks/image-20261206200345967.png)

![image-20261206200957087](/images/computer-networks/image-20261206200957087.png)

![image-20261206195814636](/images/computer-networks/image-20261206195814636.png)

![image-20261206201556230](/images/computer-networks/image-20261206201556230.png)

这题注意拆分即可

![image-20261206202311758](/images/computer-networks/image-20261206202311758.png)

### 媒体接入控制 - 动态接入控制

#### **随机接入** 

##### 总线局域网使用的协议：CSMA/CD

![image-20261206203235544](/images/computer-networks/image-20261206203235544.png)

最小帧长，确保能够识别到碰撞信号并触发重发，否则还没检测到碰撞就结束了发送，因为检测碰撞是在发送帧的时候进行检测的。

争用期：最远的两个端点之间的往返传播时间 2τ

最小帧长：2τ ×发送速率

![image-20261206204212981](/images/computer-networks/image-20261206204212981.png)

当然帧也不能太长

![image-20261206204619465](/images/computer-networks/image-20261206204619465.png)

退避时间的计算

![image-20261206205032317](/images/computer-networks/image-20261206205032317.png)

信道利用率

![image-20261206205524334](/images/computer-networks/image-20261206205524334.png)

帧发送流程

为什么要发送干扰信号？发送干扰信号就像是发生交通事故后**按下警报器**，提醒其他准备发送帧的站点不要发送

![image-20261212162215697](/images/computer-networks/image-20261212162215697.png)

帧接收流程

![image-20261212163012860](/images/computer-networks/image-20261212163012860.png)

CSMA/CD 适用于有线传输，CSMA/CA 适用于无线传输

小题目

![image-20261212170919680](/images/computer-networks/image-20261212170919680.png)

小结

![image-20261212172401363](/images/computer-networks/image-20261212172401363.png)

##### 无线局域网使用的协议

如果要在无线网卡上实现 CD，对硬件要求非常高。

<img src="/images/computer-networks/image-20261212174322143.png" alt="image-20261212174322143" style="zoom:50%;" />

![image-20261212194136874](/images/computer-networks/image-20261212194136874.png)

总的来说，等待一个DIFS是为了让高优先级帧先发送。

等待一个SIFS是为了等待 目的站由接收方转变成发送方（同时等待源站由发送方变成接收方）

**退避算法**

![image-20261212194727948](/images/computer-networks/image-20261212194727948.png)

**退避算法流程超绝演示**

![image-20261212195401190](/images/computer-networks/image-20261212195401190.png)

**信道预约**

![image-20261212200700935](/images/computer-networks/image-20261212200700935.png)

**虚拟载波监听**

![image-20261212201633828](/images/computer-networks/image-20261212201633828.png)

来点小题目

![image-20261212202120886](/images/computer-networks/image-20261212202120886.png)

小结

![image-20261212202720869](/images/computer-networks/image-20261212202720869.png)

### MAC 地址

![image-20261212203413228](/images/computer-networks/image-20261212203413228.png)

为什么需要MAC地址？

![image-20261212203743536](/images/computer-networks/image-20261212203743536.png)

MAC地址一般是存储在电可擦可可编程只读存储器中。

MAC地址虽然叫做物理地址，但是并不属于物理层

**MAC地址格式 单播和多播**

![image-20261214142951656](/images/computer-networks/image-20261214142951656.png)

**MAC地址发送顺序**

![image-20261214150742081](/images/computer-networks/image-20261214150742081.png)

**单播和多播、广播的区分**

![配图](/images/computer-networks/37045b86ecd381e29ac68a28d32e2fbcc7f2be3b02a5b27836f3b586b5530822.webp)

如果是单播地址：假设主机B要发送数据给主机C，那么本机的MAC地址后面会接上C的MAC的地址，前面会带上数据部分，然后把整个帧都发送，每个主机都会接收到帧，但是会根据目的地址判断是不是发给自己的。

如果是广播地址：那么目的地址字段就会写为如图

![配图](/images/computer-networks/134b50a635c5c50cc4c599cceef978a8427882a8132167e650e38128d9f95791.webp)

如果是多播？（多播是部分，广播是全部）

如何判断是不是多播地址？

![配图](/images/computer-networks/a4e28ef3e4ec2e6479d5cd0bea28ba19fb190879948148686409727b4201c4fd.webp)

每个主机都有自己的多播地址列表，当接收到另一个主机发送的多播帧时，首先会检查目的地址是否在自己的多播列表中出现。

### IP 地址

注意ip地址属于网络层的内容

![配图](/images/computer-networks/73af95ce131baad48672b29fc534287aece782f8495249053d849e1c0c0f542d.webp)

在逻辑上，可理解为每个主机或者路由器是同一层级的通信。

![配图](/images/computer-networks/bb250bbfadfd1f037be6b3dc8345f091eb89082a2b97203514b6897e177e6831.webp)

路由器应该是有自己的路由表的，根据ip找到下一个路由器的MAC地址。每个路由器都有进和出两个MAC地址和两个IP地址

注意最终接收到帧的主机，所看到的帧的目的地址是帧上一次经过的设备的MAC地址（有可能是路由器也可能是其他），因为源MAC地址和目的MAC地址逐个链路改变！

**知道了IP地址如何知道下一个要发送给的设备的MAC地址？（地址解析协议ARP）**

![配图](/images/computer-networks/3c6bde7380e4c166f671319f896064bfe47e71697c7585d71dae735d78e2a6bc.webp)

一段链路上，每个主机都有ARP高速缓存表。当给其他IP地址的设备费发送帧时，会先查找缓存表是否缓存有该IP对应的MAC地址，如果没有，就要发送ARP请求报文。以下是模拟的报文内容：

![配图](/images/computer-networks/167fbe27f214c514155563c22fd16420f42e5f6f732168e26f8b0692e6f750ee.webp)

报文包含广播地址，链路每个主机都收到该报文，C网卡接收到该报文交由上层的ARP进程，发现询问的是自己的MAC地址，那么先将报文携带的B的MAC地址保存到缓存表中，然后给B响应以告知自己的MAC地址

![配图](/images/computer-networks/eeacfc515d396e6b833f5f614b4bab24345fb2c48e37520c1f784c211b1d86a6.webp)

B接收到响应报文同样会把C的MAC地址保存到自己的缓存表中，然后就可以给C发送消息了。

注意：ARP协议不能够跨链路使用，只能在同一段链路/同一段网络中使用，例如下面这个就不可以使用ARP

![配图](/images/computer-networks/23796d9c34d155aa95a68488f7869fd60bd37044d37d0387054c84bd1c7cbdea.webp)

**地址的动态与静态**

![配图](/images/computer-networks/32f04be8a61ddf579915e7822743165a003c11bf992e57acb6d188f2d9628bc3.webp)

**MAC IP ARP 小结**

![配图](/images/computer-networks/a551130943d3982f70caf5afcff78b02bcb52a87c634f6d8dc1e2a31888d8158.webp)

### 集线器与交换机机区别

集线器上的主机通过共享总线发送帧给目的主机，交换机上的主机先发送帧给交换机 交换机再发送帧给目的主机

**注意：集线器工作在物理层，交换机工作在数据链路层**

**以下是单播帧的情况**  
如果是两个主机同时发送帧给另一个主机：  
集线器：那么会发生碰撞并将碰撞后的帧发送给目的主机  
交换机：会将两个帧先缓存起来，然后逐个转发给目的主机  
![配图](/images/computer-networks/4b76fb958dc3400310c21cb0fb7e185cad0ef4cec796f04daa1ca68814232f7d.webp)![配图](/images/computer-networks/9f8950d32b2a67c32e8100127caac7498870e4356b8be19bbaa7194e6aa8348a.webp)  
当各自扩展以太网的时候，集线器会发送给另一个集线器，而交换机不会

![配图](/images/computer-networks/e14d0a4e80958a84f90da37a2b1860063ab18706e65622e7c976c3aed420bb43.webp)

**以下是广播帧的情况：**

集线器和交换机基本没啥区别

简单来说，交换机可以隔离碰撞阈（冲突域）

![配图](/images/computer-networks/2a679227ec2bb80b6ec9d6f6c32e9ebe447342154595fc1eb41ca893a7b97f9c.webp)

**交换机示意图与相关介绍：**

![配图](/images/computer-networks/76cf449bec3294c158fca7278c4aa8f3091260cf3077c483954f0332ecd6a392.webp)

小结：  
![配图](/images/computer-networks/b9a45abccd41ba709bdd58eb6da16c80d85eee9697845ab34b8ba4bcd24e7776.webp)

### 以太网交换机自学习和转发帧的流程

![配图](/images/computer-networks/18420ee92639c0f5234321d7688629767d60ad6b40c2a72ff348b3d98bac1067.webp)

以下是自学习过程，一开始交换机是比较笨的

![配图](/images/computer-networks/248b8c586fb096c5867bfcdc2e6c4bd4436e6a0d666a98878e512d837fe53078.webp)

A发送帧给B，交换机1首先会将帧中的源MAC地址**登记**在帧交换表中并对应好接口号，然后开始进行**转发，** 发现没有B的MAC地址，就开始泛洪，并且扩散到包括另一台交换机的各个主机，这时候另一台交换机2也会登记A的MAC地址，并对应接口号2

B发送ACK给A，这时交换机1就会**登记**B的MAC了，并且又找到了A的MAC在表中，直接**转发**给1号，所以不会泛洪

这时候E发送帧给A，交换机2先**登记**E的MAC和接口，然后根据帧交换表把帧**转发**给接口2，交换机1收到该帧先**登记**E的MAC和接口后 再根据帧交换表把帧**转发**给接口1

如果G给A发送帧，那么因为交换机和A和G都在同一条线上，那么就会交换机和A会同时收到该帧，交换机会**登记**G的MAC和接口，交换机发现目的MAC就在1号接口，那么就不会继续转发该帧，于是丢弃该帧。

**注意，帧交换表的每条记录都不是永久的，到期自动清除，因为MAC地址和交换机接口的对应关系不是永久的，接口的主机有可能会更换。ARP缓存表也是同理**

**来点小习题**

![配图](/images/computer-networks/397df84f5c4e08f92b157140f4a5991d7426bbb9511e04d93399f7222b239653.webp)

![配图](/images/computer-networks/e81e8640226872fef2e50ad40d89da7c2710cfef08a0d28e18ad72e453cc97f9.webp)

pdu(protocol data unit) 它是计网体系结构中对等实体间进行逻辑通信的对象。例如在数据链路层中，帧就是pdu。MAC地址虽然被叫做物理地址，但是是数据链路层！

![配图](/images/computer-networks/22f593c57977e330ddd9723c05c2fede7e353bf2d4a63eb647aedc5ec5650aac.webp)

这题是凑数的

**小结**

![配图](/images/computer-networks/6a6866bd3892a64e2ae4c42d9bb5865c5c9e19f0c0e1928ea52a06e5b006a2d4.webp)

### 以太网交换机的生成树协议STP

有关网络环路和以太网的可靠性

![配图](/images/computer-networks/b3aa20cde1916fb38b60d6a5dd3a6068cfc0b29837d0f7db4185cf4ef76d6b50.webp)

广播风暴就是指其中一个设备发送广播帧后，广播帧不停的在各个以太网之间进行反复的传播。

帧交换表震荡：当自己发送的广播帧经过广播风暴后，帧会从别的设备重新传回给自己，这时候交换机对原H1对应的接口的记录会变成别的接口。随后又变成别的接口，反复震荡

![配图](/images/computer-networks/75324ac50cce34664d500f42bfc7f10926d3cab60cbf042c7d3dcb5bd8b09068.webp)

简答来说就是找连通路径，相关算法不用学（躲开数据结构与算法的折磨）

### 虚拟局域网 VLAN

#### 概述

使用一个或多个以太网交换机连起来的交换式以太网，其所有站点都属于同一个广播域

但是有弊端：  
\* 广播风暴  
\* 难以管理和维护  
\* 潜在安全问题

我们需要隔离广播域！使用**路由器**可以隔离广播域，但成本高，于是诞生**VLAN**

**Virtual Local Area Networks**

![配图](/images/computer-networks/ad07b84aeaa26fee7b809d246b28081b3e16c37ee5daa0f96a569a3916179de2.webp)

同一个 VLAN 之间可以广播通信，不同 VLAN 不能广播通信

**小结**

![配图](/images/computer-networks/4992eb230ab68ba0e41c987aad08ebcabc990c853a0a046af6e3360f9e4c1ebe.webp)

#### 实现机制

什么是802.1Q帧

![配图](/images/computer-networks/8aa93c3de33cb9c70801fb23fdb7f19647242bb6a94b2602efd7b3728a06efdf.webp)

交换机端口类型

![配图](/images/computer-networks/dfe5a79dc0c3361980667b079db421f40a5a98cfbeb1a9bae5297ead4aed0baf.webp)

交换机的每个端口有且只有一个pvid

Access 端口

![配图](/images/computer-networks/1e18b03382122581e01b88a53eba72391dc05bb65509427d7d096c862e5f89c4.webp)

Trunk 端口

![配图](/images/computer-networks/eae76edc838e2551527ab1dc54f5bf350761348be709fb3a5b55dfc0ae5b6158.webp)

注意trunk端口对已打标签的帧是不做任何处理的，

习题

![配图](/images/computer-networks/73260314b1f1fd611337646d4183507b1b52a1be021a759a34462cf7988ead66.webp)

Hybrid 端口（华为特有）

![配图](/images/computer-networks/d2d0dc14d0a0ec8db5594d76a7aae64fe13ef2581a66ff8aa3bad410fe21a475.webp)

## 第四章 网络层

### 概述

任务是实现网络互连，实现数据包在各网络之间的传输

解决问题：  
\* 是否向上提供可靠传输  
\* 寻址问题  
\* 路由选择问题

### 网络层提供的两种服务

#### 面向连接的虚电路服务

![配图](/images/computer-networks/2100fa49c61a0116e28dc5e38c204255e896f6185bd0af2e55b2bf9e91f29082.webp)

#### 无链接的数据包服务

![配图](/images/computer-networks/b7779183fa2d4889d10f9ef06e9a18b1438577f5873aedc8532d67cffd030bce.webp)

小结

![配图](/images/computer-networks/a4538ae5880d4dece578fe6aabb4cfe8515a42a68d377ff85ced6127e6ef1a27.webp)

### IPv4地址概述

IPv4地址就是给因特网(Internet)上的每一台主机(或路由器)的每一个接口分配一个在全世界范围内是唯一的32比特的标识符。

表示方法

![配图](/images/computer-networks/ec170f37b2be5eebba75d5cd3d884b34db8dd1ec7a33a58a7f2d14879eaaa739.webp)

### 分类编址的IPv4地址

![配图](/images/computer-networks/cc413b82a44ac09591940387558e00a0dc0eb25b050095d517323150d7fe599a.webp)

主机号：全0网络，全1广播

#### A类

网络号：最大最小不指派

![配图](/images/computer-networks/7a08cea8ec4b335f2a856354de780cd10466eca6311a2e8839ac7c1bcf999846.webp)

#### B类

![配图](/images/computer-networks/10b5687976840edd2bc6bb56ea6ba3f5337ba94a2e5f518d031ebfd9de539ca6.webp)

#### C类

![配图](/images/computer-networks/4a25faf86e6f605ac7d1eaf4aa4da71fe5a4a9211929324eb5933db2c0972f9b.webp)

#### 网络号速记

A: 1 \~ 126  
B: 128.0 \~ 191.255  
C: 192.0.0 \~ 223.225.225

#### 习题

![配图](/images/computer-networks/4aecc9fa7fe934f673a73932296df4f0b9d8ec2ff1a537d77c66172c9d7555ff.webp)

![配图](/images/computer-networks/4248d1e9e7ff28f3c5126251565b36f9b26db518ba15c4778af5e2b96219901a.webp)

#### 小结

![配图](/images/computer-networks/09e61457c94b10ab44cff0226d31f503779e9087f078cd04fac526052420f601.webp)

### 划分子网的IPv4地址

![配图](/images/computer-networks/542d5cc51c11d77d9f6a80e715590323155ddf4cddb2cca6f0b6014f48a88dc6.webp)

可以借用主机号的一部分位来用于子网的划分

![配图](/images/computer-networks/b2032a561eb5f890914de960b7074303d18c110013458f01c87df7cc7954f8db.webp)

我们设定一个叫做子网掩码的东西，用来对地址进行与运算，从而得到网络号和子网号。子网掩码的1的部分就是用于筛选出网络号部分和子网号部分。**一个主机的IP地址和所在子网掩码相与，得到子网的网络地址，可以用来判断需要从路由器的哪个接口进行转发**

![配图](/images/computer-networks/c5b6f70c466ac795eb6a3cb04ee40ff2fc9c546f470d4056aaad71b1a31cc69b.webp)

习题 例如：已知某个网络的地址为218.75.230.0，使用子网掩码255.255.255.128对其进行子网划分，请给出划分细节。

解答：由网络地址得知是C类地址，那么按常理来说是后面8位作为主机号，那么这8位有多少位用于子网划分？我们看子网掩码，发现后面8位中有1位是1，那么 2^1 = 2，那么划分了两个子网。每个子网中可以有最多 2^(8-1) - 2 = 126 个设备。具体如下：

![配图](/images/computer-networks/b0b2e63e0338ccaec2c26c019c497d84ff8aace0dd67f51e4744b532090c8ece.webp)

注意这里的网络地址和广播地址是除去子网号之后判断的，不是按照原来的8位来判断的。

下面是一道雷同的题：

![配图](/images/computer-networks/c4069ac196b990730cbbd0dd6f5567c46a9ae882354119b50580c20de1137f17.webp)

习题 注意这道题说的是广播分组啊，被坑了

![配图](/images/computer-networks/72b7c278a45b865950fb472d14a8f79107d37cc1288264cbb7bb9096acfba1d0.webp)

默认子网掩码

![配图](/images/computer-networks/32f5895cb7f78492efc6495e79942074923bba140dde3104ae6b2f923d9aace2.webp)

### 无分类编制的IPv4地址

**斜线记法（没有ABC类地址之分，可把地址块视作一个分类）**

![配图](/images/computer-networks/fe63c98b99aead37e45b1348869c75eb9fd9ddd4926185c296118bf45a89018b.webp)

例题

![配图](/images/computer-networks/52b3e818b939ca32456092b6aba13ec9afc80048bc31d02fd43f05c734147b04.webp)

这里的最小地址和最大地址依然分别是网络地址和广播地址  
这里的C类网的数量指的是，12位主机号中，拿前4位视为C类网络号部分，有多少个

**路由聚合（构造超网）**

![配图](/images/computer-networks/edff06e4f6d0375157dbfcd166763ce9bbad9ee6ce3286a3f212847a6edac20b.webp)

找到共同前缀后把剩余的都视作0，得到点分十进制形式，在后面加上斜线记法。

**习题**

![配图](/images/computer-networks/99b483e34d62aeb285fbd69dba101e6b6450c573acda67d330410c0457b3ddc1.webp)

注意.3是广播地址，不是某个主机

### IPv4地址的应用规划

#### 定长子网掩码

![配图](/images/computer-networks/50fc1f367b353a884a9bd5fbffe9933e51ea286197194ebc3837a30276ad8bc5.webp)

这里注意路由器接口本身也占用一个地址。先根据子网数量确定需要占用的比特位

#### 变长子网掩码

![配图](/images/computer-networks/fe66e1b7d056a40a3af8847397f1b3030c712a127bf9c74f45511fad99672b44.webp)

注意，每个网络的地址的起点最好是地址数量的整数倍，这有点类似于内存地址分配。为了节省地址，我们最好从所需地址数量较大的子网开始分配。

![配图](/images/computer-networks/002e8a36bfa006d90e46d60c0cc5bfb617c21f0ea470ea5173d4a81e31b11163.webp)

注意：这里的块大小指的是**把所需地址数向上取整到 2 的整数次幂后，得到的地址块长度**，不是每块的实际所需地址的数量

#### 小结

![配图](/images/computer-networks/2a4ff639b82c78d31efb78a0052325d9804ddec89f29f9a0aecd3eaa7282f836.webp)

### IP数据报的发送和转发过程

主要有两部分：主机发送IP数据报，路由器转发IP数据报

接下来的内容忽略了ARP请求的过程。

![配图](/images/computer-networks/f79705cd8fdebb27e84708891d2f85ab981e3d8ff429ca53f8b58c3a0d631e8e.webp)

同一个网络之间，可以直接交付IP数据报

**现在假设C要发送IP数据报给F**

主机C把F的ip地址和自己的子网掩码相与，得出的结果（这个结果就是自己所在子网的网络地址）  
把自己ip和自己子网掩码相与，得出的结果  
两者不一样，可以知道C和F不处于同一个子网

C这时候知道要先发送给路由器进行转发。那么如何知道要发送给哪个路由器？

![配图](/images/computer-networks/146358131391c3c985c2887a27ca33d8f9058cc74caa0446625056cb7debd7af.webp)

每个网络都将所连接路由器的接口视为自己的**默认网关**

如果是间接交付，则先发送给自己的默认网关，然后路由器会进行检查并判断是否转发

![配图](/images/computer-networks/7d157046a0458e72f905f45d7e28b91df7df8555a574bd04b6f5700e37a50c2f.webp)

检查IP数据报首部中的目的地址，

![配图](/images/computer-networks/4113839113cd34e0ee22990e2bd3f9681673e8a832db86fa0f80063daca0fe9c.webp)

通过相与得知下一跳要往哪个接口。注意，**这里的目的网络指的是网络地址**，不是某个主机的地址

**现在假设A要给自己的网络发送广播分组，那么广播不会越过路由器去转发广播，广播只会在A所在的子网中进行传播。因为路由器是隔离广播域的，这是为了防止广播风暴的发生。如果A要给另一个子网的主机发送广播，那么目的地址需要填写另一个子网的网络地址**

![配图](/images/computer-networks/dd5dfd8af29b733a4711191ed9ade11c0c272aadd32fd824fdd9a64bd417f9a7.webp)

**习题**

![配图](/images/computer-networks/d58e6a508bc33a9e948007ac27f50fff7ea2bed9551e63f170dc19e0ef0e2383.webp)

![配图](/images/computer-networks/8fe5534c6a38fcb47fe08ab2b0ca9454b9ca90c2a049a7f7096971615f01dbe6.webp)

![配图](/images/computer-networks/d7a292a4f612bab41317f062b956650d226f23e0b5c901eef76be8591cb1b40d.webp)

### 静态路由配置及其可能产生的路由环路问题

![配图](/images/computer-networks/f66bb78f2990f17e4d05f017a68aae7a6bd3648201e0e95600896b8d2f31055d.webp)

路由器可以通过自己的接口地址和所在的子网掩码来知道所在的子网的网络地址，从而可以填进路由表中  
如果是无法达到的网络，可以人工配置

![配图](/images/computer-networks/5e29b6a926d9c8704829ab0df8818805dc4ff570327cbb215565805dae5d649d.webp)

但是由于因特网中的路由器和主机千千万万个，一个个人工去配置路由表非常不现实，而且会使路由表变得很臃肿

所以我们搞了一个叫做默认路由的东西，只要碰到不认识IP地址的需要转发的IP数据报，就默认转发到这个地方。还有一种叫做特定主机路由的，一般用于测试。当发现有多个路由条目可选，请遵循“最长前缀匹配”。

![配图](/images/computer-networks/7415b01334fd0fe46bf4314bb955048b9133a9318005afb2092b4db895f6fcbb.webp)

**人工错误的配置了路由表，导致的路由环路如下：**

![配图](/images/computer-networks/8d50dd21996817fcae41b50cc2bb856ac7966ca29fe7c17711846dd9be34770e.webp)

IP数据报陷入了死循环，但是幸好有一个机制如下：

![配图](/images/computer-networks/2cbb55dfd844e3d2b470e92bc9d521dd56a64ea8f2b0587563650c0194edea0d.webp)

**聚合不存在的网络而导致路由环路**

![配图](/images/computer-networks/e47cd2e5ceadea269ad49ed9a40f3b0fbcdbf5410b0b6cbc4a280d2f2e753730.webp)

R2的红色条目是有R1的0 2接口的网络聚合而来，但是假设R2被负责转发一个目的网络不存在数据报，那么就经过子网掩码相与，得知下一跳是R1的接口1，但是R1收到后发现这个网络不存在，只能通过默认路由又转发给R2，如此循环。

幸好我们有黑洞路由的机制，聚合的时候，我们把聚合的网络中不存在网络写成黑洞路由，R2遵循“最长前缀匹配”原则，就会转发到null0，相当于丢弃了这个数据报。

**网络故障导致路由环路**

当路由器的某个接口故障了，就会把自己路由表中该接口所在的网络路由自动删除。当接收到了目的网络在该故障接口网络的数据报，就会走默认路由。

我们可以把故障的网络配置成黑洞路由（人工），如果该网络故障消失了，路由器自动添加路由条目，那么配置的黑洞路由自动配置为失效状态，假如又故障了，就自动生效黑洞路由。

**小结**

![配图](/images/computer-networks/6f17cf893c5f07dac4e8d28557d56a9300dcfc0cac13a92e0857c152d315d597.webp)

### 路由选择协议概述

![配图](/images/computer-networks/0a0fef291bc8a5345ee63602d5c7d1cb60489967bf4b0a0c0161bdd6fb373580.webp)

![配图](/images/computer-networks/c87b869423bba110df84e5bea63b3c9248adeef198452413f6963078024d9fa0.webp)

**路由器结构**

感觉不重要没怎么听。。。

**小结**

![配图](/images/computer-networks/5b5dbba43c01c72a86463dcd5d34e6f5212e593a361b022a203d4d8dfd95d005.webp)

### 路由信息协议RIP的基本工作原理

![配图](/images/computer-networks/eae05be719fc28ffb6f95d8158d4c04d020a364c4d211bdc12ba71b3c05a24ff.webp)

RIP 认为好的路由就是“距离短”的路由，也就是经过的路由器数量最少的路由。也就是说跳数越少越好，无论这条路由上的带宽有多小

当多条路由的跳数相同时：

![配图](/images/computer-networks/431283105016c7539ee0e8bcc4f3c29422f591f7d3f7f18e4e8c89b6152f490f.webp)

也就是将通信量均衡地分布在每条等价的路由上

RIP干什么？

![配图](/images/computer-networks/2d663159c83bd57212110b114667e877edd470189b52b590359fc72d5a8ec7e6.webp)

工作过程

![配图](/images/computer-networks/1bdba1eda7d332220815df10cdbb9c72e812d59e7dcdc508a379ff515494851d.webp)

RIP通过UDP来传输路由信息

更新规则

![配图](/images/computer-networks/d6978fcefd37f4ce7ed329860266adddf2421d9c735cebdb7662f2d25c426a20.webp)

简单来说：同下一跳，新的更新；不同下一跳，短的更新，长的不更，同距添加；新网添加

**习题**

![配图](/images/computer-networks/223cc0d1298f6dd84c2046067d9dc1c8a06f7c0ab7ca390171af720593aa83a1.webp)

注意最大只能是15跳，又被坑了

**坏消息传的慢的问题**

![配图](/images/computer-networks/3c8f9ebdea17f4d7d063ba7c8927f31a67fefefe1042f0ca52413631a4373b7d.webp)

故障了但是R1还没到发送更新的时间，但是R2先到了发送跟新的额时间，就会把 N1 2+1 R2 这个东西发送给R1，R1收到后被误导并更新到自己的路由表中，最后一直误导。。。直到跳数变为16了才停止。期间R1 R2之间发生了路由环路的问题。

![配图](/images/computer-networks/dca527674fd855b569c2bbd6fc251cb00d8aceef39997cf4b35aac4d6aa95e87.webp)

**水平分割**就是让路由器记住它从哪个接口学习到的路由信息，并且不允许它通过同一个接口把这条信息发回去，防止信息的无限循环

**习题**

![配图](/images/computer-networks/c63deb4fdcec508ba5b48cd92d4df26c76e9d0dd5aa881a742d39da96e305b82.webp)

R2的更新包含了R3发给R2的路由信息，也包括R1发送给R2的路由信息，但R3是立即发送，而R1是周期发送，所以R2被误导了。

但是R3不应该也立即发送给R1吗？这题绝对有问题。。。

**小结**

![配图](/images/computer-networks/b68b3a0324f2c327e08b9ba146094cbbc15a2783da326145b22303a0bfa17895.webp)

### 开放最短路径优先OSPF的基本工作原理

**建立和维护邻居关系**

![配图](/images/computer-networks/9c25fe44b7ff9aa09ccf23fa060f5a04c8e018ae817908726729d01f69e2f027.webp)

会有一个邻居关系表

**链路状态通告LSA**

![配图](/images/computer-networks/a945b7aab239edd4cab60dc4de61c324c404789e5750c8d2f796b87fa9f5c385.webp)

**链路状态数据库LSDB**

![配图](/images/computer-networks/badf0b50eaa90c92e11a7d28dec0b83cee36052f8e071cebcd0fd3d5db6de573.webp)

**最短路径优先SPF计算**

![配图](/images/computer-networks/f0e9c81acd573ca491ff1d149b2528bbf0b9f1cc422adfc5e60d69072975fad7.webp)

**OSPF的基本工作过程**

![配图](/images/computer-networks/17a939dc8a865431ec88bf600016f226c0c0b0f394e4519fa46784d5a7e0f508.webp)

其中数据库描述分组只是将自己数据的摘要告诉对方路由器，也就是告知对方自己知道哪些路由器的信息，如果对方不知道你已知的一些路由器的信息，就会向你发送请求分组。

可以概括为：**Hello 建邻居 → DD 亮目录 → 比较发现缺漏或过旧 → LSR 要正文 → LSU 发正文 → LSAck 确认收到 → LSDB 同步后计算路由。** 

**（备用）指定路由器(B)DR**

![配图](/images/computer-networks/7c2f83e1e00ac94a351f4d903600e887757241394df3c6f4626e67da84008b8a.webp)

可以理解为一个中心化的过程。如果是全拓扑结构，邻居数量将是n(n-1)/2，复杂度直接平方了

**区域的概念**

![配图](/images/computer-networks/7dd58b562618209ae4e7150895ac80877e82253a4b49d2dd29d731aebb419e1a.webp)

这里的R6就是接下来提到的BGP发言人

**小结**

![配图](/images/computer-networks/b5ca48aaaeadb96f9168040c4c8c753a956f8d8838de8e2662ea48b7a150199f.webp)

### 边界网关系协议BGP的基本工作原理

前两个协议都是IGP协议（用于自治系统AS内），现在这个是EGP协议（用于AS间）

![配图](/images/computer-networks/1cce1d1e456736f6cba26a655151b6fc9f9dae5305c0a09c23405df8b9fe5a80.webp)

**BGP发言人**

![配图](/images/computer-networks/c6b5f8148b2e5c06e7af513ddd57198ad560346601fac62ffbe2170cab6c710e.webp)

BGP发言人之间通过TCP协议来传输路由协议的报文

BGP发言人交换网络可达性的信息(**要到达某个网络所要经过的一系列自治系统**)

当BGP发言人互相交换了网络可达性的信息后，各BGP发言人就根据所采用的策略从收到的路由信息中找出到达各自治系统的较好的路由。也就是构造出**树形结构、不存在回路的自治系统连通图**。

![配图](/images/computer-networks/4e204135ff3fe7b064a604c2c75e71860bb261ac41dca129158c92e54e8a3992.webp)

**BGP适用于多级结构的因特网**

![配图](/images/computer-networks/26f19a5366c301a982b6053c21aecfee339b3fe5cbe4b6b5f5e6edff68a0c0cf.webp)

**有哪些报文**

![配图](/images/computer-networks/d14b854818dc94324ed59ae02ac7cf1766abe1389bf946f71f9c2631ec1fb803.webp)

**一些简单习题**

![配图](/images/computer-networks/9a623e6cd134d150c64a6bd3f4944bbfac2bc39c3024516c6f792cbaa1c16b6c.webp)

![配图](/images/computer-networks/68f2fe12634624ccbda7f8ae51181ab55220c38f776d84673b510b7dfddc87bd.webp)

原来RIP用的是UDP。。。

**小结**

![配图](/images/computer-networks/e491cdbb02bc14810bdeaa78da56ef983087a1d82c7f4378b2d6ab7dc9f85fb7.webp)

### IPv4数据包的首部格式

格式如下

![配图](/images/computer-networks/2efc942adaf0bae64641d087155a9a47e79b54787b76b236eebf8995639e18c1.webp)

**版本** 占4比特，表示IP协议的版本。通信双方使用的IP协议的版本必须一致。目前广泛使用的IP协议版本号为4(即IPv4)

**首部长度**以4字节为单位，十进制最小为5（只包含固定部分），最大为15（包含了最大的可变部分）。可以看作是以一行为单位

**填充字段**是用于确保首部长度是4字节的整数倍，使用全0进行填充

**区分服务** 利用该字段的不同数值来提供不同等级的服务质量

**总长度** 表示IP数据报的总长度（首部+数据载荷）

由于以太网MTU最大为1500个字节，但是有些数据报超过了这个长度，就需要进行分片

**标识** 属于同一个数据报的每个分片数据报都应该有相同的标识

**片偏移** 表示是从原数据的哪个字节开始的。以8字节为一个单位，也就是说要×8才能得到结果。**除最后一片外，每个分片的数据部分必须是 8 字节的整数倍**

![配图](/images/computer-networks/5cd2dcb91b92a98c97929dd72681470588c46f750db3aac3000ea30f8871aef1.webp)

**标志：** 

- DF位：1表示不允许分片，0表示允许分片
- MF位：1表示后面还有分片，0表示这是最后一个分片
- 保留位：必须是0

**生存时间字段** TTL 占8比特，最初以秒为单位，最大生存周期为255秒;路由器转发IP数据报时，将IP数据报首部中的该字段的值减去IP数据报在本路由器上所耗费的时间，若不为0就转发，否则就丢弃。

现在以“跳数”为单位，路由器转发IP数据报时，将IP数据报首部中的该字段的值减1，若不为0就转发，否则就丢弃。

这个主要是防止IP数据报在网络中永久兜圈（参考之前的路由环路）

**协议** 占8比特，指明IPv4数据报的数据部分是何种协议数据单元。常用的一些协议和相应的协议字段值如下。

![配图](/images/computer-networks/95109b564dd6c20da3350d9e50dade9a3cd4549b9bd8db51a581a02acbfb0320.webp)

**首部检验和** 占16比特，用来检测首部在传输过程中是否出现差错。比CRC检验码简单，称为因特网检验和。

IP数据报每经过一个路由器，路由器都要重新计算首部检验和，因为某些字段(生存时间、标志、片偏移等)的取值可能发生变化。

由于IP层本身并不提供可靠传输的服务，并且计算首部校验和是一项耗时的操作，因此在IPv6中，路由器不再计算首部校验和，从而更快转发IP数据报。

**源IP地址和目的IP地址** 各占32比特，用来填写发送该IP数据报的源主机的IP地址和接收该IP数据报的目的主机的IP地址。

**习题**

![配图](/images/computer-networks/bdb00c15e74e7dbfa8eb3e5040ee549e3dfb8dad311882a4260fb044ef91dd0a.webp)

![配图](/images/computer-networks/9883e1ff624cc57154cdb43c71dde4f86e003b2a99d86a2094b0c78db46d51ba.webp)

![配图](/images/computer-networks/0dd7c148d92a110c1f458942cd0d97c38ee8fd0ad991b780f317bf6296751753.webp)

![配图](/images/computer-networks/0866dfc30b89c9188aed1c6837767226d9179ba794b35ba13e4deab6ca93503c.webp)

### 网际控制报文协议ICMP

为了更有效地转发IP数据报和提高交付成功的机会，在网际层使用了网际控制报文协议

ICMP(Internet Control Message Protocol).

主机或路由器使用ICMP来发送差错报告报文和询问报文。

ICMP报文被封装在IP数据报中发送。

#### **以下是差错报告报文**

**终点不可达**

当路由器或主机不能交付数据报时，就向源点发送终点不可达报文。具体可再根据ICMP的代码字段细分为目的网络不可达目的主机不可达、目的协议不可达、目的端口不可达、目的网络未知、目的主机未知等13种错误。

如若R1的路由表中没有网络N3的记录，则无法转发报文

![配图](/images/computer-networks/f3f8759bf98fa43cc89ef1d1388b1cb2975f5d42b37d0809d3b0411dedf9bb5d.webp)

**源点抑制**

当路由器或主机由于拥塞而丢弃数据报时，就向源点发送源点抑制报文，使源点知道应当把数据报的发送速率放慢。

![配图](/images/computer-networks/ad10a19cc7b62a84a7ed0870e50bdf1044d76aef486c5adc91fe394b89df1197.webp)

**时间超过**

当路由器收到一个目的IP地址不是自己的IP数据报，会将其生存时间TTL字段的值减1。

若结果不为0，则将该IP数据报转发出去;若结果为0，除丢弃该IP数据报外，还要向源点发送时间超过报文。

另外，当终点在预先规定的时间内不能收到一个数据报的全部数据报片时，就把已收到的数据报片都丢弃，也会向源点发送时间超过报文。

**参数问题**

当路由器或目的主机收到IP数据报后，根据其首部中的检验和字段发现首部在传输过程中出现了误码，就丢弃该数据报，并向源点发送参数问题报文。

**改变路由（重定向）** 

![配图](/images/computer-networks/c04ca4755c93575ca4932818df13314c58c548ad0a703eac13910e562b81c0ff.webp)

**以下情况不应发送ICMP差错报告报文**

- 对ICMP差错报告报文不再发送ICMP差错报告报文
- 对第一个分片的数据报片的所有后续数据报片都不发送ICMP差错报告报文
- 对具有多播地址的数据报都不发送ICMP差错报告报文
- 对具有特殊地址(如127.0.0.0或0.0.0.0)的数据报不发送ICMP差错报告报文

#### 以下是ICMP询问报文

**回送请求和回答**

ICMP回送请求报文是由主机或路由器向一个特定的目的主机发出的询问。

收到此报文的主机必须给源主机或路由器发送ICMP回送回答报文。

这种询问报文用来测试目的站是否可达及了解其有关状态。

**时间戳请求和回答**

CMP时间戳请求报文是请某个主机或路由器回答当前的日期和时间。

在ICMP时间戳回答报文中有一个32位的字段，其中写入的整数代表从1900年1月1日起到当前时刻一共有多少秒。

这种询问报文用来进行时钟同步和测量时间。

#### 应用举例

**分组网间探测PING(Packet InterNet Groper)** 

用来测试主机或路由器间的连通性

使用ICMP**回送请求和回答**报文

应用层直接使用网际层的ICMP(没有通过运输层的TCP或UDP)

例如Windows中使用**ping命令**去查看与某网站的连通性就是这个原理

**跟踪路由traceroute**

用来测试IP数据报从源主机到达目的主机要经过哪些路由器

源站通过逐个发送从小到大的TTL的ICMP回送请求报文给目的主机，如果报文在途中TTL减少为0，则对应路由器发送ICMP差错报文给源站，源站增大TTL继续发送请求报文，如果TTL增长到足够发送到目的主机，主机接收到请求报文后会发送ICMP回送请求的回答报文给源站。

#### **小结**

![配图](/images/computer-networks/5dd78fb87d66b670d76d731ced3aac4e5984eab912c16ee2d634312c975da979.webp)

### 虚拟专用网VPN与网络地址转换NAT

#### VPN

![配图](/images/computer-networks/72d4ffe1402eb5150ed4101abcab3e90036ceaa7740bfb2b44bdce40fc4d07a0.webp)

![配图](/images/computer-networks/ca8d8c56dbf52dec81bf40d0c1ef4311a564ff7f3ce26abcb99b9b78d720c648.webp)

以下是一个例子

![配图](/images/computer-networks/2667808e9ea632b3331dd2353a2871fd79780f1b09ac4e5b9ee06c04ad52a624.webp)

对ip数据包进行加密，使得源地址和目的地址不对外裸露

以上是一种IP隧道技术

![配图](/images/computer-networks/fad0d03f1caa2467d2d84feec3f5e30b8a39314a3794d621309605a930b31394.webp)

#### NAT(network address translation)

以下是一些专用地址

![配图](/images/computer-networks/61b00abd412fca4830c8a76d84dbbb417495b777f16ab24673481e36b9d59b8c.webp)

NAT能使大量使用内部专用地址的专用网络用户共享少量外部全球地址来访问因特网上的主机和资源。

![配图](/images/computer-networks/75f88c049d70df4561c21c005008c17b1a7d12c0ffc026e55f874bbfd87d0133.webp)

NAT路由器给专用网中的主机分配一个临时的全球IP地址，并将IP数据报中的源地址修改为该全球IP地址。

当目的主机发送数据报给源主机，NAT路由器就会对照地址对应关系，把IP数据报的目的地址修改为专用网的地址

![配图](/images/computer-networks/7233f0c2232dfad96e74a243ede67c4be646190f471d7978ad410588d4d4b190.webp)

**NAT有局限性**

该转换方法存在一个问题:如果NAT路由器具有N个全球IP地址，那么至多只能有N个内网主机能够同时和因特网上的主机通信。

#### NAPT(network address and port translation)

**由于绝大多数的网络应用都是使用运输层协议TCP或UDP来传送数据，因此可以利用运输层的端口号和IP地址一起进行转换。** 

**这样，用一个全球IP地址就可以使多个拥有本地地址的主机同时和因特网上的主机进行通信。这种将端口号和IP地址一起进行**

**转换的技术叫作网络地址与端口号转换NAPT(Network Address and Port Translation).** 

如下表

![配图](/images/computer-networks/591cceb8e3b266ef0a1fbf0bf3812e1d5194e7b2281d17f8fce1fbd9bebdd036.webp)

外网不能首先对内网设备进行通信

![配图](/images/computer-networks/3faa585a020eafb07304fef2cecbb7fc515de3a52577a2e77dacc1616d7dfefe.webp)

![配图](/images/computer-networks/abe9c7c319233a754ffa4a7889e2cf56b5f878ca217dbcf6864dc76a6c6f226b.webp)

#### 小结

![配图](/images/computer-networks/39fd6dc6a669492bc7ac25be3a43687c571c88aaed36e543085f84fbda7e703a.webp)

## 第五章 运输层

### 概述

之前课程所介绍的计算机网络体系结构中的物理层、数据链路层以及网络层它们共同解决了将主机通过异构网络互联起来所面临的问题，实现了主机到主机的通信

但实际上在计算机网络中进行通信的真正实体是位于通信两端主机中的进程。

如何为运行在不同主机上的应用进程提供直接的通信服务是**运输层的任务**，运输层协议又称为端到端协议。

![配图](/images/computer-networks/1444da04ad6d148ddfcdd346ee791a37707fbeb95ede49bfeb4839f6a0e2630a.webp)

### 运输层端口号、复用与分用的概念

![配图](/images/computer-networks/e1024166b1b59f7cd7265cd2c7d1e5154ffa834d08ad797e24791ab29bc7d048.webp)

### 发送方复用与接收方分用

发送方的一些应用报文在运输层使用UDP协议进行封装，称为UDP复用；一些应用报文使用TCP协议进行封装；使用不同的端口号来区分不同的应用进程；然后在网络层封装成IP数据报，IP数据包中的协议字段表明了封装的是何种协议数据单元

接收方过程类似。

**如何理解复用和分用？复用可以理解为多个应用进程的报文都集中到UCP/TCP进行封装，分用可以理解为根据协议字段区分是哪个协议、然后分发给不同的应用进程。简单来讲就是集中和分发**

![配图](/images/computer-networks/5574f7ec3963491fcbefe6c8c355d0eb4a0e90654fea64fd4efaa6c15752dd28.webp)

应用层常用协议所使用的运输层熟知端口号

![配图](/images/computer-networks/49b2df70978e9d4647b16d40ab83a1f16c429368fbbc8c6b1e6f7e3c996c3101.webp)

运输层端口有何作用？

假设主机pc需要在浏览器中访问web服务器（通过输入域名来访问，但是不知道实际IP是多少），那么pc的DNS客户端进程会发送一个DNS查询请求报文来询问web服务器的IP地址是什么（这是请求内容）。然后给数据封装UDP字段，源端口使用短暂端口号中的随便一个未被占用的，目的端口使用DNS的熟知端口号53。然后封装在IP数据报中通过以太网发送给DNS服务器（单播）

但是只通过目的端口如何知道对方的IP地址？路由器中有一个DHCP进程，记录有DNS服务器的IP地址，当有新pc加入网络中，并向路由器的DHCP进程请求分配给自己一个IP地址，路由器的DHCP进程就分配一个IP给他，顺便把DNS服务器的IP地址告诉pc。这个DNS服务器的IP一般是人工静态配置好的，或者由路由器的DHCP进程分配的。

注意，现在所讲的内容都是省略了ARP请求的过程的！

![配图](/images/computer-networks/a01aadf403c5646dfac6da262928dc9d0156134f8f3759b7ea2eac16df4028b2.webp)

DNS服务器收到数据报后就解析出UDP报文，发现是端口53，然后就把数据载荷部分交给53端口的DNS进程。DNS进程把回复又发送回原pc

![配图](/images/computer-networks/2258b1e6efa2baded8a517659d8e3f24934004ead18abd6e10d1a186c7e15e4b.webp)

pc知道IP后就可以对web服务器发送HTTP请求报文了，使用TCP协议进行封装（为什么DNS用UDP，HTTP用TCP，上面有图写了协议的对应关系，DNS和HTTP属于应用层，UDP和TCP属于运输层）

![配图](/images/computer-networks/57f09b60b45e44eebf058d722dbd196519cd38f2e9800c9a877f29df53d656bc.webp)

剩下的过程和DNS的类似

一般来说，客户端的协议进程一般是选择短暂端口号，服务端的协议进程一般是熟知端口号

### UDP和TCP的对比

一个是user datagram protocol，一个是transmission control protocol

使用UDP通信的双方可以随时发送数据；使用TCP的双方必须先**三次握手**建立连接才能够发送数据，数据传输结束后需要**四次挥手**

三次握手和四次挥手详见5.8

![配图](/images/computer-networks/7e86988d069ab31239b8bdb593e2ee3deab9571e3078f8afa89cb108a6759e0a.webp)

UDP支持单播多播广播，TCP仅支持单播（就好像有一条逻辑上的可靠信道）

![配图](/images/computer-networks/1f3883bc0c596d83cb5b8e65c1a2b3aa448daea1629bef27150ce08a2aa85674.webp)

UDP对应用程序交下来的报文既不合并也不拆分，而是保留报文的边界；TCP把应用进程交下来的数据块看作是一连串的、无结构的字节流，TCP不知道它们的含义，只是将它它们的编号存储在自己发送缓存中，TCP根据发送策略，从发送缓存中提取一定数量的字节，构建TCP报文段并发送，接收方的TCP接收到TCP报文段并提取出数据载荷部分并放在接收缓存中，然后交付给应用进程，TCP不保证发送方发送的数据块和接收方接收的数据块具有对应的大小关系，因为TCP可以根据编号自行拆包和粘包。

TCP是全双工通信

![配图](/images/computer-networks/ec1554c4bb5db48323e7be6539e55c5ce07aed8ca3975fe845db4b6cde70015d.webp)

UDP发送方如果发送的UDP数据报在internet中被某个路由器丢弃了，发送不会做任何处理；接收方可以通过校验和字段来检验收到的数据报是否正确，如果不正确，只是丢弃而已

TCP接收方如果接收到误码，也是直接丢弃，但是发送方会触发超时重传。接收方如果正确接收，就按 TCP 序号处理数据并发送 ACK：若报文段正好是从当前期望序号开始的连续数据，就把数据放入接收缓冲区，并确认到目前为止连续收到的字节，ACK 号填写下一个期望收到的字节序号；若报文段乱序到达，则先把数据缓存起来，不越过中间的缺口确认，并重复发送当前期望序号的 ACK；若收到重复数据，则丢弃重复部分并再次发送 ACK。ACK 可以累积，也可以延迟发送，不必等到整个字节流接收完毕。发送方收到 ACK 后确认相应数据；

![配图](/images/computer-networks/f5bb9c7e26eaf277759c094104472f0792eaac9211314acddab9a0bf33418dbd.webp)

数据报首部也有区别

![配图](/images/computer-networks/a0ddfaf4654309fd8f1a616f1c0fc98d31159b6baf1a566a66d32075e555b6dd.webp)

**小结**

![配图](/images/computer-networks/8da31395c899a47080d4277b7348008c72932944c49cb9e74392900bb5d884c9.webp)












